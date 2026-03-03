const User = require('../models/User');
// We import Mark and Attendance so we can build the complex Layered logic!
const Mark = require('../models/Mark'); 
const Attendance = require('../models/Attendance');

// Helper to build the HTML Table structure
const wrapInTable = (title, filters, headerHtml, bodyHtml) => {
    return `
        <div style="font-family: Arial, sans-serif; width: 100%; height: 100%;">
            <div style="background: #1e1b4b; color: white; padding: 8px; font-weight: bold; border-radius: 6px 6px 0 0; text-align: center; text-transform: uppercase;">
                ${title}
            </div>
            <div style="background: #e0e7ff; color: #3730a3; padding: 6px; font-size: 11px; font-weight: bold; border-bottom: 2px solid #3730a3;">
                Filters ➔ Class: [${filters.targetClass}] | Condition: [${filters.condition}]
            </div>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; background: white;">
                <thead style="background-color: #f3f4f6; border-bottom: 2px solid #cbd5e1;">
                    <tr>${headerHtml}</tr>
                </thead>
                <tbody>
                    ${bodyHtml || `<tr><td colspan="5" style="padding: 10px; text-align: center; color: #94a3b8;">No data found for these filters.</td></tr>`}
                </tbody>
            </table>
        </div>
    `;
};

// The Main Engine
const compileElements = async (elements, schoolId, studentContext) => {
    return await Promise.all(elements.map(async (el) => {
        let compiled = { ...el };

        // 1. PROCESS SINGLE VARIABLES
        if (el.type === 'variable') {
            if (el.field === 'student_name') compiled.content = studentContext ? studentContext.name : "________________";
            if (el.field === 'class_name') compiled.content = studentContext ? studentContext.studentClass : "________________";
            if (el.field === 'current_date') compiled.content = new Date().toLocaleDateString();
            compiled.type = 'text'; 
        }

        // 2. PROCESS DYNAMIC LISTS & LAYERED FILTERS
        if (el.type === 'list') {
            const f = el.filters || { targetClass: 'all', condition: 'all' };
            const targetClass = f.targetClass === 'all' ? null : f.targetClass;
            
            let header = '';
            let rows = '';
            let title = el.field.replace('list_', '').replace(/_/g, ' ');

            // A. STUDENTS (Active & Archived)
            if (el.field === 'list_students_active' || el.field === 'list_students_archived') {
                let query = { role: 'student', schoolId };
                if (targetClass) query.studentClass = targetClass;
                query.status = el.field === 'list_students_active' ? { $ne: 'Archived' } : 'Archived';
                
                const students = await User.find(query).sort({ name: 1 });
                header = `<th style="padding:8px; border:1px solid #e5e7eb;">#</th><th style="padding:8px; border:1px solid #e5e7eb;">Full Name</th><th style="padding:8px; border:1px solid #e5e7eb;">Class</th>`;
                rows = students.map((s, i) => `<tr><td style="padding:8px; border:1px solid #e5e7eb;">${i+1}</td><td style="padding:8px; border:1px solid #e5e7eb; font-weight:bold;">${s.name}</td><td style="padding:8px; border:1px solid #e5e7eb;">${s.studentClass || '-'}</td></tr>`).join('');
            }

            // B. STAFF & TEACHERS
            else if (el.field === 'list_teachers' || el.field === 'list_staff') {
                const roleType = el.field === 'list_teachers' ? 'teacher' : { $in: ['staff', 'admin', 'secretary'] };
                const staff = await User.find({ role: roleType, schoolId });
                header = `<th style="padding:8px; border:1px solid #e5e7eb;">#</th><th style="padding:8px; border:1px solid #e5e7eb;">Name</th><th style="padding:8px; border:1px solid #e5e7eb;">Email</th>`;
                rows = staff.map((s, i) => `<tr><td style="padding:8px; border:1px solid #e5e7eb;">${i+1}</td><td style="padding:8px; border:1px solid #e5e7eb; font-weight:bold;">${s.name}</td><td style="padding:8px; border:1px solid #e5e7eb;">${s.email}</td></tr>`).join('');
            }

            // C. MARKS & RANKINGS (The Complex Filter Logic!)
            else if (el.field === 'list_top_students') {
                let query = { role: 'student', schoolId };
                if (targetClass) query.studentClass = targetClass;
                const students = await User.find(query);
                
                // Fetch marks for these students
                const marks = await Mark.find({ schoolId, studentId: { $in: students.map(s => s._id) } });
                
                // Calculate Averages
                let ranked = students.map(student => {
                    const studentMarks = marks.filter(m => m.studentId.toString() === student._id.toString());
                    const avg = studentMarks.length > 0 ? studentMarks.reduce((sum, m) => sum + (m.average || 0), 0) / studentMarks.length : 0;
                    return { ...student.toObject(), average: avg };
                });

                // Apply Layer 2 Filter (Condition: Above 10 or Below 10)
                if (f.condition === 'above_10') ranked = ranked.filter(s => s.average >= 10);
                if (f.condition === 'below_10') ranked = ranked.filter(s => s.average < 10 && s.average > 0);
                
                // Sort by highest average
                ranked.sort((a, b) => b.average - a.average);

                header = `<th style="padding:8px; border:1px solid #e5e7eb;">Rank</th><th style="padding:8px; border:1px solid #e5e7eb;">Student Name</th><th style="padding:8px; border:1px solid #e5e7eb;">Class</th><th style="padding:8px; border:1px solid #e5e7eb;">Average</th>`;
                rows = ranked.map((s, i) => `<tr><td style="padding:8px; border:1px solid #e5e7eb; font-weight:bold; color:#d97706;">#${i+1}</td><td style="padding:8px; border:1px solid #e5e7eb; font-weight:bold;">${s.name}</td><td style="padding:8px; border:1px solid #e5e7eb;">${s.studentClass}</td><td style="padding:8px; border:1px solid #e5e7eb; font-weight:bold; color:${s.average >= 10 ? 'green' : 'red'};">${s.average.toFixed(2)}</td></tr>`).join('');
            }

            // D. ATTENDANCE REPORTS
            else if (el.field === 'list_attendance_students') {
                let sQuery = { role: 'student', schoolId };
                if (targetClass) sQuery.studentClass = targetClass;
                const students = await User.find(sQuery).select('_id name studentClass');
                
                const absences = await Attendance.find({ 
                    schoolId, status: 'Absent', student: { $in: students.map(s => s._id) } 
                }).populate('student', 'name studentClass').sort({ date: -1 }).limit(30);

                header = `<th style="padding:8px; border:1px solid #e5e7eb;">Date</th><th style="padding:8px; border:1px solid #e5e7eb;">Student Name</th><th style="padding:8px; border:1px solid #e5e7eb;">Class</th>`;
                rows = absences.map(a => `<tr><td style="padding:8px; border:1px solid #e5e7eb; color:red;">${new Date(a.date).toLocaleDateString()}</td><td style="padding:8px; border:1px solid #e5e7eb; font-weight:bold;">${a.student?.name || 'Unknown'}</td><td style="padding:8px; border:1px solid #e5e7eb;">${a.student?.studentClass || '-'}</td></tr>`).join('');
            }

            // Compile to HTML element
            compiled.content = wrapInTable(title, f, header, rows);
            compiled.type = 'html'; 
        }
        
        return compiled;
    }));
};

module.exports = { compileElements };