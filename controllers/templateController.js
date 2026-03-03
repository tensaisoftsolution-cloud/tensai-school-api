const DocumentTemplate = require('../models/DocumentTemplate');
const User = require('../models/User'); // 🌟 Bringing in the User model for real data!

const getTemplates = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const templates = await DocumentTemplate.find({ schoolId }).sort({ isFavorite: -1, createdAt: -1 });
        res.json(templates);
    } catch (error) { res.status(500).json({ message: "Error fetching templates" }); }
};

const createTemplate = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const { name, purpose, elements, bgOpacity } = req.body;
        let backgroundUrl = null;
        if (req.file) backgroundUrl = req.file.path.replace(/\\/g, "/");
        const parsedElements = elements ? JSON.parse(elements) : [];

        const template = await DocumentTemplate.create({ 
            schoolId, name, purpose, backgroundUrl, bgOpacity: bgOpacity || 1, elements: parsedElements 
        });
        res.status(201).json(template);
    } catch (error) { res.status(500).json({ message: "Error creating template" }); }
};

const updateTemplate = async (req, res) => {
    try {
        const { name, purpose, elements, bgOpacity, removeBackground } = req.body;
        let updateData = { name, purpose, bgOpacity: bgOpacity || 1 };
        
        if (elements) updateData.elements = JSON.parse(elements);
        if (req.file) updateData.backgroundUrl = req.file.path.replace(/\\/g, "/");
        else if (removeBackground === 'true') updateData.backgroundUrl = null;

        const template = await DocumentTemplate.findByIdAndUpdate(req.params.id, updateData, { new: true });
        res.json(template);
    } catch (error) { res.status(500).json({ message: "Error updating template" }); }
};

const toggleFavorite = async (req, res) => {
    try {
        const template = await DocumentTemplate.findById(req.params.id);
        template.isFavorite = !template.isFavorite;
        await template.save();
        res.json(template);
    } catch (error) { res.status(500).json({ message: "Error" }); }
};

const deleteTemplate = async (req, res) => {
    try {
        await DocumentTemplate.findByIdAndDelete(req.params.id);
        res.json({ message: "Template deleted" });
    } catch (error) { res.status(500).json({ message: "Error" }); }
};

// 🌟 THE REAL DATABASE COMPILER
const compileTemplate = async (req, res) => {
    try {
        const { id } = req.params;
        const { studentId } = req.query; 
        const template = await DocumentTemplate.findById(id);

        if (!template) return res.status(404).json({ message: "Not found" });

        let studentContext = null;
        if (studentId) studentContext = await User.findById(studentId);

        // Process elements and inject REAL DATA
        const compiledElements = await Promise.all(template.elements.map(async (el) => {
            let compiled = { ...el.toObject() };

            // 1. Resolve Single Variables
            if (el.type === 'variable') {
                if (el.field === 'student_name') compiled.content = studentContext ? studentContext.name : "________________";
                if (el.field === 'class_name') compiled.content = studentContext ? studentContext.studentClass : "________________";
                if (el.field === 'current_date') compiled.content = new Date().toLocaleDateString();
                compiled.type = 'text'; // Convert to standard text block for printing
            }

            // 2. Resolve Dynamic Lists (REAL DB QUERIES)
            if (el.type === 'list') {
                const f = el.filters || {};
                let dataRows = '';
                let tableHeader = '';

                // A. Querying Students
                if (el.field.includes('list_students')) {
                    let query = { role: 'student', schoolId: template.schoolId };
                    if (f.targetClass && f.targetClass !== 'all') query.studentClass = f.targetClass;
                    
                    if (el.field === 'list_students_active') query.status = { $ne: 'Archived' };
                    if (el.field === 'list_students_archived') query.status = 'Archived';
                    
                    const students = await User.find(query).sort({ name: 1 });
                    
                    tableHeader = `<th style="padding:8px; border:1px solid #ddd;">#</th><th style="padding:8px; border:1px solid #ddd;">Name / الإسم</th><th style="padding:8px; border:1px solid #ddd;">Class / القسم</th>`;
                    dataRows = students.map((s, i) => `<tr><td style="padding:8px; border:1px solid #ddd;">${i+1}</td><td style="padding:8px; border:1px solid #ddd; font-weight:bold;">${s.name}</td><td style="padding:8px; border:1px solid #ddd;">${s.studentClass || '-'}</td></tr>`).join('');
                }
                
                // B. Querying Staff/Teachers
                else if (el.field === 'list_teachers' || el.field === 'list_staff') {
                    const roleType = el.field === 'list_teachers' ? 'teacher' : { $in: ['staff', 'admin', 'secretary'] };
                    const staff = await User.find({ role: roleType, schoolId: template.schoolId });
                    
                    tableHeader = `<th style="padding:8px; border:1px solid #ddd;">#</th><th style="padding:8px; border:1px solid #ddd;">Name / الإسم</th><th style="padding:8px; border:1px solid #ddd;">Email / البريد</th>`;
                    dataRows = staff.map((s, i) => `<tr><td style="padding:8px; border:1px solid #ddd;">${i+1}</td><td style="padding:8px; border:1px solid #ddd; font-weight:bold;">${s.name}</td><td style="padding:8px; border:1px solid #ddd;">${s.email}</td></tr>`).join('');
                }

                // Build the final HTML Table
                compiled.content = `
                    <div style="font-family: Arial, sans-serif; width: 100%;">
                        <table style="width: 100%; border-collapse: collapse; font-size: 14px; text-align: left; background: white;">
                            <thead style="background-color: #f3f4f6;">
                                <tr>${tableHeader}</tr>
                            </thead>
                            <tbody>
                                ${dataRows || `<tr><td colspan="4" style="padding:8px; text-align:center; color:gray;">No records found for these filters.</td></tr>`}
                            </tbody>
                        </table>
                    </div>
                `;
                compiled.type = 'html'; 
            }
            return compiled;
        }));

        res.json({ ...template.toObject(), elements: compiledElements });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Error compiling template" });
    }
};

module.exports = { getTemplates, createTemplate, updateTemplate, toggleFavorite, deleteTemplate, compileTemplate };