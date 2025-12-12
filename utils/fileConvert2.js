const fs = require("fs");
const path = require("path");
const libre = require("libreoffice-convert-win");
const tmp = require("tmp");

async function convertDocxToPdf(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    const file = fs.readFileSync(inputPath);

    libre.convert(file, ".pdf", undefined, (err, done) => {
      if (err) return reject(`Error converting file: ${err}`);

      fs.writeFileSync(outputPath, done);
      resolve(true);
    });
  });
}

async function Docx_Pdf(datauri) {
    try {
        const inputTmp = tmp.fileSync({ postfix: ".docx" });
        const outputTmp = tmp.fileSync({ postfix: ".pdf" });

        fs.writeFileSync(inputTmp.name, Buffer.from(datauri, "base64"));

        await convertDocxToPdf(inputTmp.name, outputTmp.name);

        const pdfBase64 = fs.readFileSync(outputTmp.name).toString("base64");

        return pdfBase64;
    }
    catch(err) {
        console.log("Error convert "+err.message)
        return null;
    }
}


module.exports = {Docx_Pdf}