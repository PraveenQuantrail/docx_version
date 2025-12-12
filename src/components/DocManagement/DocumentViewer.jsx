import React, { useState, useEffect, useRef } from "react";
import {
  FaTimes,
  FaEdit,
  FaDownload,
  FaEye,
  FaExternalLinkAlt,
  FaSave,
  FaFilePdf,
  FaFileWord,
  FaFileAlt,
  FaFileCode,
} from "react-icons/fa";
import { FiFile, FiFileText } from "react-icons/fi";
import { toast } from "react-toastify";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import PdfView from "./PdfView";

/*
  DocumentViewer.jsx (updated)

  Goals:
  - Preserve all existing behaviors (edit/save/download/new-tab preview).
  - Improve .docx preview fidelity WITHOUT backend changes by:
      1) Trying docx-preview (DOM renderer) first (dynamic import).
      2) If docx-preview fails or produces empty output, try mammoth (docx -> HTML).
      3) If mammoth fails, fall back to the existing JSZip-based parseDocxToHtml (kept mostly as-is).
  - Keep existing helpers and UI intact; add docx-render container and proper cleanup.
  - Avoid changing other app code; drop-in replacement for your original component.
  - Requirements: install docx-preview and mammoth in your frontend:
      npm install docx-preview mammoth
    (You already have jszip & file-saver.)
*/

//
// Helpers (kept / adapted from your original file)
//

function escapeHtml(unsafe) {
  if (unsafe == null) return "";
  return String(unsafe)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatFileSize(bytes) {
  if (bytes === 0) return "0 Bytes";
  if (!bytes && bytes !== 0) return "N/A";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

// Convert data URL (base64) to Blob
function dataUrlToBlob(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return new Blob([]);
  const parts = dataUrl.split(",");
  const byteString = atob(parts[1] || "");
  const mimeString = parts[0].split(":")[1].split(";")[0];
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
  return new Blob([ab], { type: mimeString });
}

//
// Fallback parser: your existing parseDocxToHtml (slightly trimmed/kept compatible).
// It returns { html, objectUrls } where objectUrls are created blob URLs used for images embedded in docx.
// (I kept core logic you provided; this is the final fallback if higher-fidelity renderers fail.)
//
async function parseDocxToHtml(arrayBuffer) {
  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const docFile = zip.file("word/document.xml");
    if (!docFile) throw new Error("word/document.xml not found in docx");

    const xmlStr = await docFile.async("string");
    const parser = new DOMParser();
    const xml = parser.parseFromString(xmlStr, "application/xml");

    // Parse relationships to map rId -> target path
    const relsFile = zip.file("word/_rels/document.xml.rels");
    const relsMap = {};
    if (relsFile) {
      try {
        const relsStr = await relsFile.async("string");
        const relsXml = parser.parseFromString(relsStr, "application/xml");
        const rels = relsXml.getElementsByTagName("Relationship");
        for (let i = 0; i < rels.length; i++) {
          const rel = rels[i];
          const id = rel.getAttribute("Id") || rel.getAttribute("RID") || rel.getAttribute("rId") || rel.getAttribute("id");
          let target = rel.getAttribute("Target") || rel.getAttribute("target") || "";
          if (!id || !target) continue;
          if (target.startsWith("..")) target = target.replace(/^(\.\.\/)+/, "");
          let fullPath = target.startsWith("word/") ? target : `word/${target}`;
          fullPath = fullPath.replace(/^word\/\.\//, "word/");
          relsMap[id] = fullPath;
        }
      } catch (err) {
        console.warn("Failed to parse document.xml.rels:", err);
      }
    }

    // Collect media files as blob URLs
    const imagesByPath = {};
    const objectUrls = [];
    const mediaFiles = Object.keys(zip.files).filter((p) => p.startsWith("word/media/"));
    for (const mediaPath of mediaFiles) {
      try {
        const file = zip.file(mediaPath);
        if (!file) continue;
        const blob = await file.async("blob");
        const url = URL.createObjectURL(blob);
        imagesByPath[mediaPath] = url;
        objectUrls.push(url);
      } catch (err) {
        console.warn("Failed to create blob for media:", mediaPath, err);
      }
    }

    // Map images by relId
    const imagesByRelId = {};
    for (const [rid, path] of Object.entries(relsMap)) {
      if (imagesByPath[path]) imagesByRelId[rid] = imagesByPath[path];
    }

    // namespace-agnostic local name helper
    function localName(node) {
      return node.localName || node.nodeName.split(":").pop();
    }

    // find elements ignoring namespace
    function findElems(parent, local) {
      const out = [];
      if (!parent || !parent.getElementsByTagName) return out;
      const all = parent.getElementsByTagName("*");
      for (let i = 0; i < all.length; i++) {
        if (localName(all[i]) === local) out.push(all[i]);
      }
      return out;
    }

    // extract text runs with basic formatting
    function extractTextRuns(node) {
      const runs = [];
      const rNodes = findElems(node, "r");
      for (let ri = 0; ri < rNodes.length; ri++) {
        const run = rNodes[ri];
        const tNodes = findElems(run, "t");
        for (let ti = 0; ti < tNodes.length; ti++) {
          const textNode = tNodes[ti];
          let text = textNode.textContent || "";
          if (text === "") continue;
          const rPr = findElems(run, "rPr")[0];
          const isBold = !!(rPr && findElems(rPr, "b")[0]);
          const isItalic = !!(rPr && findElems(rPr, "i")[0]);
          const isUnderline = !!(rPr && findElems(rPr, "u")[0]);

          let formattedText = escapeHtml(text);
          if (isUnderline) formattedText = `<u>${formattedText}</u>`;
          if (isItalic) formattedText = `<em>${formattedText}</em>`;
          if (isBold) formattedText = `<strong>${formattedText}</strong>`;

          runs.push(formattedText);
        }
      }

      if (runs.length === 0) {
        const tNodes = findElems(node, "t");
        for (let i = 0; i < tNodes.length; i++) {
          const text = tNodes[i].textContent || "";
          if (text.trim() === "") continue;
          runs.push(escapeHtml(text));
        }
      }
      return runs.join(" ");
    }

    // extract images (blip / v:imagedata)
    function extractImagesFromNode(node) {
      let out = "";
      const blips = findElems(node, "blip");
      for (let bi = 0; bi < blips.length; bi++) {
        const blip = blips[bi];
        const embedId = blip.getAttribute("r:embed") || blip.getAttribute("r:id") || blip.getAttribute("embed");
        const url = imagesByRelId[embedId] || imagesByPath[relsMap[embedId]] || null;
        if (url) {
          out += `<img src="${url}" class="max-w-full h-auto rounded-lg shadow-sm my-4 border border-gray-200" alt="Document image" />`;
        }
      }
      const vImgs = findElems(node, "imagedata");
      for (let vi = 0; vi < vImgs.length; vi++) {
        const v = vImgs[vi];
        const rid = v.getAttribute("r:id") || v.getAttribute("r:embed");
        if (rid && imagesByRelId[rid]) {
          out += `<img src="${imagesByRelId[rid]}" class="max-w-full h-auto rounded-lg shadow-sm my-4 border border-gray-200" alt="Document image" />`;
        }
      }
      return out;
    }

    // recursive content extraction (text, images, textboxes, shapes)
    function extractContentFromNode(node) {
      let out = "";

      const textHtml = extractTextRuns(node);
      if (textHtml && textHtml.trim() !== "") out += textHtml;

      out += extractImagesFromNode(node);

      // textboxes (w:txbxContent)
      const txbxContents = findElems(node, "txbxContent");
      for (let i = 0; i < txbxContents.length; i++) {
        const tx = txbxContents[i];
        const pNodes = findElems(tx, "p");
        const pieces = [];
        for (let pi = 0; pi < pNodes.length; pi++) {
          const piece = extractContentFromNode(pNodes[pi]);
          if (piece && piece.trim() !== "") pieces.push(piece);
        }
        if (pieces.length > 0) {
          out += `<div class="docx-textbox p-2 my-2 bg-white" style="border:1px solid #d1d5db;padding:8px;border-radius:6px;">${pieces.join("<br/>")}</div>`;
        }
      }

      // legacy v:textbox
      const vTextBoxes = findElems(node, "textbox");
      for (let i = 0; i < vTextBoxes.length; i++) {
        const tx = vTextBoxes[i];
        const innerTxbx = findElems(tx, "txbxContent")[0];
        const pieces = [];
        if (innerTxbx) {
          const pNodes = findElems(innerTxbx, "p");
          for (let pi = 0; pi < pNodes.length; pi++) {
            const piece = extractContentFromNode(pNodes[pi]);
            if (piece && piece.trim() !== "") pieces.push(piece);
          }
        } else {
          const text = extractTextRuns(tx);
          if (text) pieces.push(text);
        }
        if (pieces.length > 0) {
          out += `<div class="docx-textbox p-2 my-2 bg-white" style="border:1px solid #d1d5db;padding:8px;border-radius:6px;">${pieces.join("<br/>")}</div>`;
        }
      }

      // v:shape (shapes, flowchart boxes)
      const vShapes = findElems(node, "shape");
      for (let si = 0; si < vShapes.length; si++) {
        const shape = vShapes[si];
        let shapeText = "";
        const innerTxbx = findElems(shape, "txbxContent")[0];
        if (innerTxbx) {
          const pNodes = findElems(innerTxbx, "p");
          const pieces = [];
          for (let pi = 0; pi < pNodes.length; pi++) {
            const piece = extractContentFromNode(pNodes[pi]);
            if (piece && piece.trim() !== "") pieces.push(piece);
          }
          shapeText = pieces.join("<br/>");
        } else {
          shapeText = extractTextRuns(shape);
        }

        let styleAttr = shape.getAttribute("style") || "";
        const strokeAttr = shape.getAttribute("strokecolor") || shape.getAttribute("stroke");
        let borderCss = "";
        if (strokeAttr) borderCss = `border:1px solid ${strokeAttr};`;
        else if (styleAttr) {
          const strokeMatch = styleAttr.match(/stroke:\s*([^;]+)/i) || styleAttr.match(/strokecolor:\s*([^;]+)/i);
          if (strokeMatch) borderCss = `border:1px solid ${strokeMatch[1]};`;
          else {
            const bw = styleAttr.match(/border:\s*([^;]+)/i);
            if (bw) borderCss = `border:${bw[1]};`;
          }
        }

        if (shapeText && shapeText.trim() !== "") {
          out += `<div class="docx-shape p-2 my-2 rounded-md" style="${borderCss}padding:8px;border-radius:6px;background:#fff">${shapeText}</div>`;
        }
      }

      // breaks & tabs
      const breaks = findElems(node, "br");
      if (breaks.length > 0) out += "<br/>".repeat(breaks.length);
      const tabs = findElems(node, "tab");
      if (tabs.length > 0) out += "&emsp;".repeat(tabs.length);

      return out;
    }

    // Walk body children in order
    const body = xml.getElementsByTagName("w:body")?.[0];
    if (!body) throw new Error("Invalid docx: missing w:body");

    let html = "";
    for (let ni = 0; ni < body.childNodes.length; ni++) {
      const child = body.childNodes[ni];
      const name = localName(child);
      if (!name) continue;
      if (name === "p") {
        const content = extractContentFromNode(child);
        if (content && content.trim() !== "") {
          const pPr = child.getElementsByTagName("w:pPr")?.[0];
          const pStyle = pPr?.getElementsByTagName("w:pStyle")?.[0];
          const styleVal = pStyle?.getAttribute("w:val") || "";
          if (/Heading/i.test(styleVal) || /Title/i.test(styleVal)) {
            const level = /1/.test(styleVal) ? 1 : /2/.test(styleVal) ? 2 : 3;
            html += `<h${level} class="text-${level === 1 ? "2xl" : level === 2 ? "xl" : "lg"} font-bold text-gray-900 mb-4 mt-6">${content}</h${level}>`;
          } else {
            html += `<p class="text-gray-700 mb-3 leading-relaxed">${content}</p>`;
          }
        }
      } else if (name === "tbl") {
        try {
          const rows = child.getElementsByTagName("w:tr");
          html += `<div class="docx-table my-4 overflow-auto"><table class="min-w-full border-collapse border border-gray-200">`;
          for (let ri = 0; ri < rows.length; ri++) {
            html += "<tr>";
            const row = rows[ri];
            const cells = row.getElementsByTagName("w:tc");
            for (let ci = 0; ci < cells.length; ci++) {
              const cell = cells[ci];
              const pNodes = cell.getElementsByTagName("w:p");
              const pieces = [];
              for (let pi = 0; pi < pNodes.length; pi++) {
                const piece = extractContentFromNode(pNodes[pi]);
                if (piece && piece.trim() !== "") pieces.push(piece);
              }
              const cellHtml = pieces.join("<br/>") || "&nbsp;";
              html += `<td class="border border-gray-200 align-top p-2 text-sm">${cellHtml}</td>`;
            }
            html += "</tr>";
          }
          html += `</table></div>`;
        } catch (tblErr) {
          console.warn("Failed to parse table", tblErr);
        }
      } else {
        // ignore other nodes
      }
    }

    if (!html) html = `<p class="text-gray-700">No extractable content</p>`;
    return { html, objectUrls };
  } catch (err) {
    console.error("parseDocxToHtml error", err);
    throw err;
  }
}

//
// DocumentViewer component
//

export default function DocumentViewer({ document, onClose, onSaveDocument }) {
  const [fileUrl, setFileUrl] = useState(null); // blob URL for file (pdf or original) or server preview
  const [fileContent, setFileContent] = useState(""); // HTML or text fallback
  const [isEditing, setIsEditing] = useState(false);
  const [editedContent, setEditedContent] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [currentFile, setCurrentFile] = useState(null);
  const [docxObjectUrls, setDocxObjectUrls] = useState([]); // urls produced by parser that need revoking


  const [docxData,setdocxData] = useState({download:null,view:null});

  // container where docx-preview (DOM renderer) or mammoth HTML will be injected
  const docxContainerRef = useRef(null);

  const isEditableFile = (name = document?.name) => {
    const fileType = name?.split(".").pop()?.toLowerCase();
    return ["txt", "md", "html"].includes(fileType);
  };

  useEffect(() => {
    let mounted = true;
    let localBlobUrl = null;
    // store object URLs we create here so we can revoke them later
    let createdObjUrls = [];

    const cleanup = () => {
      // revoke any created object URLs
      createdObjUrls.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch (e) {}
      });
      setDocxObjectUrls((prev) => {
        prev.forEach((u) => {
          try {
            URL.revokeObjectURL(u);
          } catch (e) {}
        });
        return [];
      });
      // revoke local blob URL
      if (localBlobUrl) {
        try {
          URL.revokeObjectURL(localBlobUrl);
        } catch (e) {}
        localBlobUrl = null;
      }
      // revoke fileUrl state if it points to a blob we created
      try {
        if (fileUrl && fileUrl.startsWith("blob:")) {
          URL.revokeObjectURL(fileUrl);
        }
      } catch (e) {}
      // clear any injected DOM and revoke img blob URLs inside
      if (docxContainerRef.current) {
        try {
          const imgs = docxContainerRef.current.querySelectorAll("img");
          imgs.forEach((img) => {
            const s = img.getAttribute("src") || "";
            if (s.startsWith("blob:")) {
              try {
                URL.revokeObjectURL(s);
              } catch (e) {}
            }
          });
        } catch (e) {}
        docxContainerRef.current.innerHTML = "";
      }
    };

    const tryDocxPreview = async (arrayBuffer) => {
      try {
        const mod = await import("docx-preview");
        const renderFn = mod?.render || mod?.renderAsync || mod?.default || mod?.renderFile;
        if (typeof renderFn !== "function") throw new Error("docx-preview render function not found");

        if (!docxContainerRef.current) throw new Error("docx container not mounted");
        docxContainerRef.current.innerHTML = "";
        const maybe = renderFn(arrayBuffer, docxContainerRef.current, { className: "docx-preview-render" });

        // Wait for the render to finish or timeout
        const renderTimeout = 4000;
        if (maybe && typeof maybe.then === "function") {
          await Promise.race([maybe, new Promise((res) => setTimeout(res, renderTimeout))]);
        } else {
          // allow a short tick for DOM injection
          await new Promise((r) => setTimeout(r, 50));
        }

        // If container has meaningful DOM, consider it success
        const domHtml = docxContainerRef.current && docxContainerRef.current.innerHTML;
        if (domHtml && domHtml.trim().length > 10) {
          return true;
        }
        // Not successful: clear container and fall back
        docxContainerRef.current.innerHTML = "";
        return false;
      } catch (err) {
        console.warn("docx-preview error:", err);
        return false;
      }
    };

    const tryMammoth = async (arrayBuffer) => {
      try {
        const mammoth = await import("mammoth");
        const options = {
          convertImage: mammoth.images.inline(function (image) {
            return image.read("base64").then(function (imageBuffer) {
              return { src: "data:" + image.contentType + ";base64," + imageBuffer };
            });
          }),
        };
        const result = await mammoth.convertToHtml({ arrayBuffer }, options);
        const html = result?.value || "";
        if (html && html.trim().length > 10) {
          if (docxContainerRef.current) docxContainerRef.current.innerHTML = html;
          return true;
        }
        return false;
      } catch (err) {
        console.warn("mammoth error:", err);
        return false;
      }
    };

    const load = async () => {
      setIsLoading(true);
      setFileContent("");
      setEditedContent("");
      setDocxObjectUrls([]);

      if (!document || !document.data) {
        setIsLoading(false);
        return;
      }

      // convert data url to blob
      const blob =  dataUrlToBlob(document.data[0]);
      const file = new File([blob], document.name, { type: document.mime_type || blob.type || "application/octet-stream" });
      if (!mounted) return;
      setCurrentFile(file);

      // create local blob url (useful for pdf iframe or download)
      localBlobUrl = URL.createObjectURL(blob);
      createdObjUrls.push(localBlobUrl);
      if (!mounted) return;
      setFileUrl(localBlobUrl);

      const ext = (document.name.split(".").pop() || "").toLowerCase();

      // editable text types
      if (isEditableFile(document.name)) {
        try {
          const text = await blob.text();
          if (!mounted) return;
          setFileContent(text);
          setEditedContent(text);
        } catch (err) {
          setFileContent("");
          setEditedContent("");
        } finally {
          if (mounted) setIsLoading(false);
        }
        return;
      }

      // handle docx specially (try docx-preview -> mammoth -> fallback parser)
      if (ext === "docx") {
        try {
          // const arrayBuffer = await blob.arrayBuffer();

          // // 1) try docx-preview
          // const okPreview = await tryDocxPreview(arrayBuffer);
          // if (okPreview) {
          //   if (!mounted) return;
          //   setIsLoading(false);
          //   // We don't have explicit objectUrls to manage here; but we'll still scan and revoke on cleanup.
          //   setDocxObjectUrls((prev) => prev);
          //   return;
          // }

          // // 2) try mammoth
          // const okMammoth = await tryMammoth(arrayBuffer);
          // if (okMammoth) {
          //   if (!mounted) return;
          //   setIsLoading(false);
          //   return;
          // }

          // 3) fallback JSZip parser
          try {
            // const result = await parseDocxToHtml(arrayBuffer);
            // if (!mounted) {
            //   // revoke created object urls if any
            //   (result?.objectUrls || []).forEach((u) => {
            //     try {
            //       URL.revokeObjectURL(u);
            //     } catch (e) {}
            //   });
            //   return;
            // }
            // setFileContent(result.html || "");
            // setDocxObjectUrls(result.objectUrls || []);

            setdocxData({download:document.data[0],view:document.data[1]});
            console.log(document.data)

          } catch (err) {
            console.error("DOCX fallback parse error:", err);
            toast.error("Unable to preview .docx (file may be unsupported)");
            setFileContent("");
          } finally {
            if (mounted) setIsLoading(false);
          }
        } catch (err) {
          console.error("DOCX processing error:", err);
          toast.error("Error loading document preview");
          if (mounted) setIsLoading(false);
        }
        return;
      }

      // pdf: show iframe of local blob
      if (ext === "pdf") {
        if (mounted) setIsLoading(false);
        return;
      }

      // fallback: try to read as text
      try {
        const text = await blob.text();
        if (!mounted) return;
        setFileContent(text);
      } catch (err) {
        setFileContent("");
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    load();

    return () => {
      mounted = false;
      // cleanup created urls and container
      try {
        createdObjUrls.forEach((u) => {
          try {
            URL.revokeObjectURL(u);
          } catch (e) {}
        });
      } catch (e) {}
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document]);

  // revoke docxObjectUrls on unmount/change
  useEffect(() => {
    return () => {
      if (docxObjectUrls && docxObjectUrls.length > 0) {
        docxObjectUrls.forEach((u) => {
          try {
            URL.revokeObjectURL(u);
          } catch (e) {}
        });
      }
      // Also revoke img srcs inside container (as extra safety)
      if (docxContainerRef.current) {
        try {
          const imgs = docxContainerRef.current.querySelectorAll("img");
          imgs.forEach((img) => {
            const s = img.getAttribute("src") || "";
            if (s.startsWith("blob:")) {
              try {
                URL.revokeObjectURL(s);
              } catch (e) {}
            }
          });
        } catch (e) {}
      }
    };
  }, [docxObjectUrls]);

  const handleDownload = () => {
    if (currentFile) saveAs(currentFile, document.name);
  };

  const markdownToHtml = (md) => {
    if (!md) return "";
    return md
      .split("\n")
      .map((line) => {
        if (line.startsWith("# ")) return `<h1>${escapeHtml(line.replace("# ", ""))}</h1>`;
        if (line.startsWith("## ")) return `<h2>${escapeHtml(line.replace("## ", ""))}</h2>`;
        if (line.startsWith("### ")) return `<h3>${escapeHtml(line.replace("### ", ""))}</h3>`;
        if (line.startsWith("- ") || line.startsWith("* ")) return `<li>${escapeHtml(line.replace(/^[-*] /, ""))}</li>`;
        if (line.trim() === "") return "<br/>";
        return `<p>${escapeHtml(line)}</p>`;
      })
      .join("");
  };

  const openPreviewInNewTab = () => {
    if (!fileUrl && !fileContent && (!docxContainerRef.current || !docxContainerRef.current.innerHTML)) {
      toast.warn("Preview not ready yet.");
      return;
    }

    const ext = (document.name.split(".").pop() || "").toLowerCase();

    if (ext === "pdf") {
      window.open(fileUrl, "_blank");
      return;
    }

    let innerHtml = "";
    if (ext === "docx") {
      window.open(docxData.view,"_blank")
    } else if (ext === "md") {
      innerHtml = markdownToHtml(fileContent);
    } else if (ext === "html") {
      innerHtml = fileContent;
    } else {
      innerHtml = `<pre>${escapeHtml(fileContent || "")}</pre>`;
    }

    const fullHtml = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${escapeHtml(
      document.name
    )} - Preview</title><script src="https://cdn.tailwindcss.com"></script><style>body{font-family:Inter,system-ui,Arial,sans-serif;padding:20px}.docx-content img{max-width:100%;height:auto}</style></head><body><h1 style="font-size:18px;margin-bottom:8px">${escapeHtml(
      document.name
    )}</h1>${innerHtml}</body></html>`;

    const blob = new Blob([fullHtml], { type: "text/html" });
    const previewUrl = URL.createObjectURL(blob);
    const newWindow = window.open(previewUrl, "_blank");
    if (newWindow) newWindow.focus();
    // Note: not revoking previewUrl immediately to allow tab to load.
  };

  const handleEdit = () => setIsEditing(true);

  const handleSave = async () => {
    try {
      const blob = new Blob([editedContent], { type: document.mime_type || "text/plain" });
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onload = async () => {
        const base64Data = reader.result;
        await onSaveDocument(document.id, base64Data, document.name);
        const newFile = new File([blob], document.name, { type: document.mime_type || "text/plain" });
        setCurrentFile(newFile);
        setIsEditing(false);
        setFileContent(editedContent);
        toast.success("Document saved successfully!");
      };
    } catch (err) {
      toast.error("Failed to save document");
    }
  };

  const handleCancelEdit = () => {
    setEditedContent(fileContent);
    setIsEditing(false);
  };

  const getFileIcon = (fileName) => {
    const ext = fileName.split(".").pop()?.toLowerCase();
    switch (ext) {
      case "pdf":
        return <FaFilePdf className="text-red-500 text-4xl" />;
      case "docx":
        return <FaFileWord className="text-blue-500 text-4xl" />;
      case "txt":
        return <FaFileAlt className="text-gray-500 text-4xl" />;
      case "md":
        return <FiFileText className="text-blue-400 text-4xl" />;
      case "html":
        return <FaFileCode className="text-orange-500 text-4xl" />;
      default:
        return <FiFile className="text-gray-400 text-4xl" />;
    }
  };

  const renderFileContent = () => {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center h-full">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Loading document...</p>
          </div>
        </div>
      );
    }

    const fileType = (document.name || "").split(".").pop()?.toLowerCase();

    if (isEditing) {
      return (
        <div className="h-full flex flex-col">
          <div className="flex-1 overflow-auto">
            <textarea
              value={editedContent}
              onChange={(e) => setEditedContent(e.target.value)}
              className="w-full h-full p-6 font-mono text-sm border-0 resize-none focus:outline-none bg-white"
              spellCheck={false}
              placeholder="Start editing your document..."
            />
          </div>
          <div className="border-t border-gray-200 p-4 bg-gray-50 flex justify-between items-center">
            <span className="text-sm text-gray-600">Editing {document.name}</span>
            <div className="flex gap-2">
              <button onClick={handleCancelEdit} className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50">
                Cancel
              </button>
              <button onClick={handleSave} className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600">
                <FaSave size={14} />
                Save Changes
              </button>
            </div>
          </div>
        </div>
      );
    }

    switch (fileType) {
      case "pdf":
        return <iframe src={fileUrl} className="w-full h-full border-0" title={document.name} />;
      case "txt":
        return (
          <div className="h-full flex flex-col bg-white">
            <div className="flex-1 overflow-auto p-6">
              <div className="max-w-4xl mx-auto bg-white rounded-lg border border-gray-200 shadow-sm">
                <pre className="whitespace-pre-wrap font-mono text-gray-800 text-sm leading-relaxed bg-white p-6">{fileContent}</pre>
              </div>
            </div>
          </div>
        );
      case "md":
        return (
          <div className="h-full flex flex-col bg-white">
            <div className="flex-1 overflow-auto p-6">
              <div className="max-w-4xl mx-auto">
                <div className="prose prose-lg max-w-none">
                  <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-8">
                    {fileContent.split("\n").map((line, index) => {
                      if (line.startsWith("# ")) return <h1 key={index} className="text-3xl font-bold text-gray-900 mb-6 mt-8 border-b border-gray-200 pb-2">{line.replace("# ", "")}</h1>;
                      if (line.startsWith("## ")) return <h2 key={index} className="text-2xl font-bold text-gray-800 mb-4 mt-6">{line.replace("## ", "")}</h2>;
                      if (line.startsWith("### ")) return <h3 key={index} className="text-xl font-bold text-gray-700 mb-3 mt-5">{line.replace("### ", "")}</h3>;
                      if (line.startsWith("#### ")) return <h4 key={index} className="text-lg font-semibold text-gray-700 mb-2 mt-4">{line.replace("#### ", "")}</h4>;
                      if (line.startsWith("- ") || line.startsWith("* ")) return <li key={index} className="ml-6 text-gray-700 mb-2 leading-relaxed">{line.replace(/^[-*] /, "")}</li>;
                      if (line.startsWith("> ")) return <blockquote key={index} className="border-l-4 border-purple-500 pl-4 italic text-gray-600 mb-4 bg-purple-50 py-2 px-4 rounded-r">{line.replace("> ", "")}</blockquote>;
                      if (line.trim() === "") return <br key={index} />;
                      return <p key={index} className="text-gray-700 mb-4 leading-relaxed">{line}</p>;
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      case "html":
        return (
          <div className="h-full flex flex-col bg-white">
            <div className="flex-1 overflow-auto p-6">
              <div className="max-w-4xl mx-auto bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-8 prose prose-lg max-w-none" dangerouslySetInnerHTML={{ __html: fileContent }} />
              </div>
            </div>
          </div>
        );
      case "docx":
        // docx rendering: docx-preview or mammoth may have injected DOM into docxContainerRef,
        // otherwise fallback HTML is in fileContent.
        const domExists = docxContainerRef.current && docxContainerRef.current.innerHTML && docxContainerRef.current.innerHTML.trim().length > 0;
        return (
          <div className="h-full flex flex-col bg-white">
            <div className="flex-1 overflow-auto p-1 h-full">
              <div className="max-w-6xl mx-auto h-full">
                <div className="bg-white rounded-lg border border-gray-50 shadow-sm p-1 h-full">
                  {/* <div ref={docxContainerRef} className="docx-content" /> */}
                  {/* {!domExists && fileContent && <div className="mt-4" dangerouslySetInnerHTML={{ __html: fileContent }} />} */}
                  {/* {domExists && !fileContent && <div className="text-center text-gray-500">No preview available</div>} */}
                  {docxData.view && <PdfView pdfDataUri={docxData.view} /> }
                  {!docxData.view && <div className="text-center text-red-500">No preview available</div>}
                </div>
              </div>
            </div>
          </div>
        );
      default:
        return (
          <div className="flex flex-col items-center justify-center h-full text-gray-500 bg-gray-50 p-8">
            {getFileIcon(document.name)}
            <p className="mt-4 text-lg font-medium text-gray-700">Document Preview</p>
            <p className="text-sm text-gray-500 mt-2 text-center">Preview not available for this file type.<br />Please download the file to view its contents.</p>
            <button onClick={handleDownload} className="mt-6 flex items-center gap-2 px-6 py-3 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors shadow-sm">
              <FaDownload size={16} /> Download File
            </button>
          </div>
        );
    }
  };

  const isPdfFile = (document?.name || "").toLowerCase().endsWith(".pdf");

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black bg-opacity-75">
      <div className="bg-white rounded-xl shadow-2xl max-w-6xl w-full max-h-[90vh] overflow-hidden border border-gray-200">
        <div className="flex justify-between items-center p-6 border-b border-gray-200 bg-gradient-to-r from-purple-50 to-indigo-50">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-full bg-white text-purple-600 shadow-sm border border-gray-200">
              <FaEye size={20} />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-gray-800">{document?.name}</h2>
              <p className="text-sm text-gray-500">Document Viewer • {formatFileSize(document?.size)} • {document?.uploaded_at ? new Date(document.uploaded_at).toLocaleDateString() : ""}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {isEditableFile(document?.name) && !isEditing && (
              <button onClick={handleEdit} className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors shadow-sm">
                <FaEdit size={14} /> Edit
              </button>
            )}
            {!isEditing && (
              <>
                <button onClick={openPreviewInNewTab} className="flex items-center gap-2 px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition-colors shadow-sm">
                  <FaExternalLinkAlt size={14} /> Open in New Tab
                </button>
                {!isPdfFile && (
                  <button onClick={handleDownload} className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors shadow-sm">
                    <FaDownload size={16} /> Download
                  </button>
                )}
              </>
            )}
            <button onClick={onClose} className="p-2 rounded-full hover:bg-white text-gray-500 hover:text-gray-700 transition-colors border border-transparent hover:border-gray-300">
              <FaTimes size={20} />
            </button>
          </div>
        </div>

        <div className="h-[calc(90vh-120px)] bg-gray-100">
          {renderFileContent()}
        </div>
      </div>
    </div>
  );
}