const { spawn } = require("child_process");
const path = require("path");

function startLibreOffice() {
  const sofficePath = "C:\\Program Files\\LibreOffice\\program\\soffice.exe"; 

  const args = [
    "--headless",
    "--accept=socket,host=127.0.0.1,port=8100;urp;StarOffice.ServiceManager",
    "--norestore",
    "--nofirststartwizard",
    "--nologo",
    "--nodefault"
  ];

  console.log("Starting LibreOffice headless server...");

  const process = spawn(sofficePath, args, {
    detached: true, // keep running independently
    stdio: "ignore",
  });

  process.unref(); // allow Node.js to exit while soffice stays running

  console.log("LibreOffice server started on port 8100.");
}

startLibreOffice();
