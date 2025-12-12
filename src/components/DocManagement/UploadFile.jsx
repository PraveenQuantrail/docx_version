import React, { useState, useRef } from "react";
import { motion } from "framer-motion";
import { FaFileUpload, FaTimes, FaSync } from "react-icons/fa";
import { FiUpload, FiX } from "react-icons/fi";
import { toast } from "react-toastify";
import { useDropzone } from "react-dropzone";
import CustomSelect from "./CustomSelect";

// Format file size helper function
function formatFileSize(bytes) {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export default function UploadFile({
  topics,
  selectedTopic,
  setSelectedTopic,
  file,
  setFile,
  isUploading,
  uploadProgress,
  uploadCanceled,
  handleAddDocument,
  cancelUpload,
  docApi
}) {
  const uploadIntervalRef = useRef(null);

  // Prepare options for CustomSelect
  const topicOptions = [
    { value: "", label: "Choose a topic" },
    ...(topics || []).map((topic) => ({ 
      value: topic.name, 
      label: topic.name 
    }))
  ];

  // Configure dropzone for file uploads
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    maxSize: 52428800, // 50MB in bytes
    onDrop: (acceptedFiles, rejectedFiles) => {
      if (rejectedFiles.length > 0) {
        if (rejectedFiles[0].errors[0].code === "file-too-large") {
          toast.error("File size exceeds 50MB limit");
        } else {
          toast.error("Invalid file type. Please upload PDF, DOCX, TXT, MD, or HTML files.");
        }
        return;
      }

      setFile(acceptedFiles[0]);
    },
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
      "text/plain": [".txt"],
      "text/markdown": [".md"],
      "text/html": [".html"],
    },
    multiple: false,
  });

  return (
    <motion.div 
      initial={{ y: 20, opacity: 0 }} 
      animate={{ y: 0, opacity: 1 }} 
      transition={{ duration: 0.4 }} 
      className="lg:col-span-1 bg-white rounded-lg shadow-sm border border-gray-200 p-5"
    >
      <h2 className="text-lg font-semibold mb-4 text-gray-700">Upload File</h2>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            Select Topic
          </label>
          <CustomSelect
            ariaLabel="Select topic"
            value={selectedTopic}
            onChange={setSelectedTopic}
            options={topicOptions}
            disabled={isUploading}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            Select File (Max 50MB)
          </label>
          <div
            {...getRootProps()}
            className={`flex items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
              isDragActive
                ? "border-[#5D3FD3] bg-purple-50"
                : "border-gray-300 hover:border-purple-400 hover:bg-purple-50"
            } ${isUploading ? "opacity-50 cursor-not-allowed" : ""}`}
          >
            <input {...getInputProps()} disabled={isUploading} />
            <div className="flex flex-col items-center justify-center pt-5 pb-6">
              <FiUpload className="w-8 h-8 mb-3 text-gray-400" />
              <p className="mb-2 text-sm text-gray-500">
                <span className="font-semibold">Click to upload</span> or drag and drop
              </p>
              <p className="text-xs text-gray-500">
                PDF, DOCX, TXT, MD, HTML (MAX. 50MB)
              </p>
            </div>
          </div>

          {file && !isUploading && !uploadCanceled && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="mt-3 flex items-center justify-between bg-gray-50 p-3 rounded-md border border-gray-200"
            >
              <div className="flex items-center">
                <div className="p-2 bg-purple-100 rounded-md mr-3">
                  <FaFileUpload className="text-purple-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-900 truncate max-w-xs">
                    {file.name}
                  </p>
                  <p className="text-xs text-gray-500">
                    {formatFileSize(file.size)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setFile(null)}
                className="text-gray-500 hover:text-red-500 p-1 rounded-full hover:bg-gray-200"
              >
                <FiX className="text-lg" />
              </button>
            </motion.div>
          )}

          {/* Upload Progress */}
          {isUploading && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 bg-gray-50 p-4 rounded-lg border border-gray-200"
            >
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm font-medium text-gray-700">
                  Uploading...
                </span>
                <span className="text-sm font-medium text-purple-600">
                  {uploadProgress}%
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-gray-200 rounded-full h-2.5 mb-3 overflow-hidden">
                <motion.div
                  className="bg-gradient-to-r from-purple-500 to-[#5D3FD3] h-2.5 rounded-full"
                  initial={{ width: "0%" }}
                  animate={{ width: `${uploadProgress}%` }}
                  transition={{ ease: "easeOut", duration: 0.3 }}
                />
              </div>

              {/* Wave Animation Container */}
              <div className="relative h-1 mb-4 overflow-hidden">
                <motion.div
                  className="absolute bottom-0 left-0 right-0 h-1 bg-purple-300 opacity-50"
                  animate={{
                    scaleX: [1, 1.5, 1],
                    opacity: [0.5, 0.8, 0.5],
                  }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
                />
              </div>

              <button
                onClick={cancelUpload}
                className="flex items-center text-sm text-red-500 hover:text-red-700 mt-2"
              >
                <FaTimes className="mr-1" />
                Cancel Upload
              </button>
            </motion.div>
          )}

          {/* Upload Canceled Message */}
          {uploadCanceled && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center"
            >
              <div className="bg-red-100 p-2 rounded-full mr-3">
                <FiX className="text-red-500" />
              </div>
              <div>
                <p className="text-sm font-medium text-red-800">
                  Upload canceled
                </p>
                <p className="text-xs text-red-600">The upload was stopped</p>
              </div>
            </motion.div>
          )}
        </div>

        <button
          onClick={handleAddDocument}
          disabled={!file || !selectedTopic || isUploading}
          className="w-full bg-[#5D3FD3] text-white rounded whitespace-nowrap text-sm sm:text-base hover:bg-[#6d4fe4] focus:outline-none focus:ring-[#5D3FD3] transition px-4 py-2.5 font-medium flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
        >
          {isUploading ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
              Uploading...
            </>
          ) : (
            <>
              <FaFileUpload className="text-sm" />
              Upload File
            </>
          )}
        </button>
      </div>
    </motion.div>
  );
}