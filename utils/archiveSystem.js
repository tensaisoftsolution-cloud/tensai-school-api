const fs = require('fs');
const path = require('path');

/**
 * Moves a student's folder to the Archive Vault
 * Structure: archives / YEAR / Student_Folder
 */
const archiveStudentFolder = (student) => {
    try {
        // 1. Identify the Source Folder (Active)
        // Reconstruct the folder name logic from uploadMiddleware
        const safeName = student.name.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
        const role = 'student'; 
        const folderName = `${safeName}_(${role})`;
        
        const sourcePath = path.join(__dirname, '..', 'uploads', folderName);

        // 2. Prepare the Destination (Archive)
        const currentYear = new Date().getFullYear().toString();
        const archiveRoot = path.join(__dirname, '..', 'archives');
        const yearFolder = path.join(archiveRoot, currentYear);
        const destPath = path.join(yearFolder, folderName);

        // Check if Source Exists
        if (!fs.existsSync(sourcePath)) {
            console.log(`⚠️ No physical folder found for ${student.name} at ${sourcePath}`);
            return null; // Nothing to move
        }

        // 3. Create Archive Directory if missing
        if (!fs.existsSync(archiveRoot)) fs.mkdirSync(archiveRoot);
        if (!fs.existsSync(yearFolder)) fs.mkdirSync(yearFolder);

        // 4. Move the Folder (Rename is faster than Copy+Delete)
        fs.renameSync(sourcePath, destPath);
        console.log(`✅ Moved ${student.name} to Archives/${currentYear}`);

        // 5. Return the new Base Path for Database updates
        // We return the prefix that needs to replace 'uploads/'
        return `archives/${currentYear}/${folderName}`;

    } catch (error) {
        console.error("❌ Archiving Error:", error);
        throw new Error("Failed to archive student files.");
    }
};

module.exports = { archiveStudentFolder };