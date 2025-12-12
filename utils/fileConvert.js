const fs = require("fs");
const { exec } = require("child_process");
const tmp = require("tmp");
const path = require("path");

async function convertDocxDataUriToPdfDataUri(docxDataUri) {
  return new Promise((resolve, reject) => {
    try {
      // Extract Base64
      const base64 = docxDataUri.split(",")[1];
      if (!base64) return reject("Invalid DOCX Data URI.");

      const docxBuffer = Buffer.from(base64, "base64");

      // Debug logs
      console.log("Base64 length:", base64.length);
      console.log("DOCX buffer size:", docxBuffer.length);

      if (docxBuffer.length < 100) {
        return reject("DOCX file seems empty or invalid.");
      }

      // Save DOCX temp file
      const docxTmp = tmp.fileSync({ postfix: ".docx" });
      fs.writeFileSync(docxTmp.name, docxBuffer);

      // Output directory
      const outDir = tmp.dirSync();

      // Full Windows path to soffice.exe
      const soffice = `"C:\\Program Files\\LibreOffice\\program\\soffice.exe"`;

      const cmd = `${soffice} --headless --nologo --nodefault --nolockcheck --nofirststartwizard --invisible --norestore --convert-to pdf --outdir "${outDir.name}" "${docxTmp.name}"`;

      exec(cmd, (err) => {
        if (err) return reject("LibreOffice error: " + err);

        const pdfFile = path.basename(docxTmp.name).replace(".docx", ".pdf");
        const pdfPath = path.join(outDir.name, pdfFile);

        if (!fs.existsSync(pdfPath)) {
          return reject("PDF was not generated.");
        }

        const pdfBuffer = fs.readFileSync(pdfPath);
        const pdfBase64 = pdfBuffer.toString("base64");
        const pdfDataUri = pdfBase64;

        resolve(pdfDataUri);
      });
    } catch (e) {
      reject(e);
    }
  });
}


module.exports = {convertDocxDataUriToPdfDataUri}