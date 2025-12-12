import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FaFolder,
  FaPlus,
  FaTimes,
  FaEdit,
  FaTrash,
  FaChevronLeft,
  FaChevronRight,
  FaSync,
} from "react-icons/fa";
import {
  FiFolderPlus,
  FiSearch,
} from "react-icons/fi";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import Swal from "sweetalert2";
import { docApi } from '../../utils/api';
import UploadFile from './UploadFile';
import DocumentsPopup from './DocumentsPopup'; 

/* Custom Select Component */
export function CustomSelect({ value, onChange, options, disabled, ariaLabel }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const listRef = useRef(null);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  // Move focus to selected option when opening
  useEffect(() => {
    if (open && listRef.current) {
      const selectedIndex = options.findIndex((opt) => opt.value === value);
      const children = listRef.current.querySelectorAll("[role='option']");
      if (children && children[selectedIndex]) {
        children[selectedIndex].focus();
      } else if (children[0]) {
        children[0].focus();
      }
    }
  }, [open, options, value]);

  const handleToggle = () => {
    if (!disabled) setOpen((v) => !v);
  };

  const handleSelect = (opt) => {
    onChange(opt.value);
    setOpen(false);
  };

  const handleOptionKeyDown = (e, opt, idx) => {
    const key = e.key;
    const children = listRef.current
      ? Array.from(listRef.current.querySelectorAll("[role='option']"))
      : [];
    if (key === "Enter" || key === " ") {
      e.preventDefault();
      handleSelect(opt);
    } else if (key === "ArrowDown") {
      e.preventDefault();
      const next = children[idx + 1] || children[0];
      next && next.focus();
    } else if (key === "ArrowUp") {
      e.preventDefault();
      const prev = children[idx - 1] || children[children.length - 1];
      prev && prev.focus();
    } else if (key === "Home") {
      e.preventDefault();
      children[0] && children[0].focus();
    } else if (key === "End") {
      e.preventDefault();
      children[children.length - 1] && children[children.length - 1].focus();
    } else if (key === "Escape") {
      setOpen(false);
    }
  };

  const selectedOption =
    options.find((opt) => opt.value === value) || { label: "Choose a topic" };

  return (
    <div ref={rootRef} className="relative inline-block w-full text-sm">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={handleToggle}
        disabled={disabled}
        className={`w-full text-left flex items-center justify-between gap-2 bg-white border border-gray-300 rounded-md px-3 py-2.5 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition ${
          disabled ? "opacity-50 cursor-not-allowed" : ""
        }`}
      >
        <span className="truncate" title={selectedOption.label}>
          {selectedOption.label}
        </span>
        {/* custom arrow */}
        <svg
          className={`w-4 h-4 text-gray-500 transition-transform ${
            open ? "transform rotate-180" : ""
          }`}
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 011.08 1.04l-4.25 4.25a.75.75 0 01-1.08 0L5.21 8.27a.75.75 0 01.02-1.06z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open && (
        <div
          ref={listRef}
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded-md shadow-lg py-1 max-h-56 overflow-auto focus:outline-none"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            return (
              <div
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                tabIndex={0}
                onClick={() => handleSelect(opt)}
                onKeyDown={(e) => handleOptionKeyDown(e, opt, idx)}
                className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-gray-50 focus:bg-gray-50 focus:outline-none transition
                  ${isSelected ? "bg-purple-50 text-purple-700 font-medium" : "text-gray-700"}`}
              >
                <span className="truncate" title={opt.label}>
                  {opt.label}
                </span>
                {isSelected && (
                  <svg
                    className="w-4 h-4 text-purple-600"
                    viewBox="0 0 20 20"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5 10l3 3L15 6"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Format file size helper function
export function formatFileSize(bytes) {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

// Format file count for display
function formatFileCount(count) {
  if (count === 0) return "Nil";
  if (count === 1) return "1 file";
  return `${count} files`;
}

// Main Component
export default function DocManagement() {
  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState("");
  const [file, setFile] = useState(null);
  const [showCreateTopicModal, setShowCreateTopicModal] = useState(false);
  const [newTopicName, setNewTopicName] = useState("");
  const [isCreatingTopic, setIsCreatingTopic] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingTopic, setEditingTopic] = useState(null);
  const [editTopicName, setEditTopicName] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [topicsPerPage] = useState(10);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadCanceled, setUploadCanceled] = useState(false);
  const [refreshAnimation, setRefreshAnimation] = useState(false);
  const [selectedTopicForDocuments, setSelectedTopicForDocuments] = useState(null);
  const [loading, setLoading] = useState(true);
  const [totalPages, setTotalPages] = useState(1);

  const uploadIntervalRef = useRef(null);

  // Fetch topics memoized so it can be safely used in useEffect deps
  const fetchTopics = useCallback(async () => {
    try {
      setLoading(true);
      const data = await docApi.getAllTopics({
        page: currentPage,
        limit: topicsPerPage,
        search: searchQuery
      });
      // Sort topics by created_at in ascending order (oldest first)
      const sortedTopics = data.topics.sort((a, b) => 
        new Date(a.created_at) - new Date(b.created_at)
      );
      setTopics(sortedTopics);
      setTotalPages(data.totalPages);
    } catch (error) {
      toast.error(error.message || 'Failed to fetch topics');
    } finally {
      setLoading(false);
    }
  }, [currentPage, topicsPerPage, searchQuery]);

  // Fetch topics on component mount and when search/page changes
  useEffect(() => {
    fetchTopics();
  }, [fetchTopics]);

  // Filter topics based on search query (now handled by backend)
  const filteredTopics = topics;

  // Get current topics for pagination
  const currentTopics = filteredTopics;

  // Change page
  const paginate = (pageNumber) => setCurrentPage(pageNumber);

  // Handle escape key to close modals
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        if (showCreateTopicModal) setShowCreateTopicModal(false);
        if (editingTopic) setEditingTopic(null);
        if (selectedTopicForDocuments) setSelectedTopicForDocuments(null);
      }
    };

    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [showCreateTopicModal, editingTopic, selectedTopicForDocuments]);

  // Clean up interval on unmount
  useEffect(() => {
    return () => {
      if (uploadIntervalRef.current) {
        clearInterval(uploadIntervalRef.current);
      }
    };
  }, []);

  // Create new topic with modal
  const handleCreateTopic = async (e) => {
    e.preventDefault();

    if (!newTopicName.trim()) {
      toast.error("Please enter a topic name");
      return;
    }

    setIsCreatingTopic(true);

    try {
      const result = await docApi.createTopic(newTopicName.trim());
      setNewTopicName("");
      setShowCreateTopicModal(false);
      await fetchTopics(); // Refresh the list
      toast.success(result.message);
    } catch (error) {
      toast.error(error.message || 'Failed to create topic');
    } finally {
      setIsCreatingTopic(false);
    }
  };

  // Simulate file upload with progress
  const simulateUpload = (topicId) => {
    setIsUploading(true);
    setUploadProgress(0);
    setUploadCanceled(false);

    let progress = 0;
    uploadIntervalRef.current = setInterval(() => {
      progress += Math.floor(Math.random() * 10) + 1;
      if (progress >= 100) {
        progress = 100;
        clearInterval(uploadIntervalRef.current);

        // Complete the upload
        handleActualUpload(topicId);
      }
      setUploadProgress(progress);
    }, 200);
  };

  // Actual file upload to backend
  const handleActualUpload = async (topicId) => {
    try {
      await docApi.uploadDocument(topicId, file);
      
      setFile(null);
      setSelectedTopic("");
      setUploadProgress(0);
      setIsUploading(false);
      toast.success("File uploaded successfully!");
      await fetchTopics(); // Refresh topics to update file counts
    } catch (error) {
      setUploadProgress(0);
      setIsUploading(false);
      toast.error(error.message || 'Failed to upload file');
    }
  };

  // Handle file upload
  const handleAddDocument = () => {
    if (!selectedTopic) {
      toast.warn("Please select a topic first.");
      return;
    }
    if (!file) {
      toast.warn("Please choose a file to upload.");
      return;
    }

    // Find topic ID from selected topic name
    const topic = topics.find(t => t.name === selectedTopic);
    if (!topic) {
      toast.error('Selected topic not found');
      return;
    }

    // Check if topic has reached file limit
    if (topic.files >= topic.max_files) {
      toast.error(`Topic cannot have more than ${topic.max_files} files`);
      return;
    }

    simulateUpload(topic.id);
  };

  // Cancel upload
  const cancelUpload = () => {
    if (uploadIntervalRef.current) {
      clearInterval(uploadIntervalRef.current);
    }
    setUploadCanceled(true);
    setIsUploading(false);

    setTimeout(() => {
      setUploadProgress(0);
      setUploadCanceled(false);
    }, 1500);
  };

  // Handle edit topic
  const handleEditTopic = async (e) => {
    e.preventDefault();

    if (!editTopicName.trim()) {
      toast.error("Please enter a topic name");
      return;
    }

    try {
      await docApi.updateTopic(editingTopic.id, editTopicName.trim());
      setEditingTopic(null);
      setEditTopicName("");
      await fetchTopics(); // Refresh the list
      toast.success("Topic updated successfully!");
    } catch (error) {
      toast.error(error.message || 'Failed to update topic');
    }
  };

  // Handle delete topic
  const handleDeleteTopic = async (topic) => {
    Swal.fire({
      title: "Are you sure?",
      text: `You are about to delete the topic "${topic.name}". This action cannot be undone.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      cancelButtonColor: "#5D3FD3",
      confirmButtonText: "Yes, delete it!",
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await docApi.deleteTopic(topic.id);
          await fetchTopics(); // Refresh the list
          toast.success(`Topic "${topic.name}" deleted successfully!`);
        } catch (error) {
          toast.error(error.message || 'Failed to delete topic');
        }
      }
    });
  };

  // Start editing a topic
  const startEditingTopic = (topic) => {
    setEditingTopic(topic);
    setEditTopicName(topic.name);
  };

  // Handle refresh topics
  const handleRefresh = async () => {
    setRefreshAnimation(true);
    try {
      await fetchTopics();
      toast.success("Topics refreshed successfully!");
    } catch (error) {
      toast.error(error.message || 'Failed to refresh topics');
    } finally {
      setRefreshAnimation(false);
    }
  };

  // Handle topic click to show documents
  const handleTopicClick = (topic) => {
    setSelectedTopicForDocuments(topic);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen p-3 sm:p-6 bg-gray-50 text-gray-800"
    >
      {/* Toast Container */}
      <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} closeOnClick pauseOnHover draggable />

      {/* Use a full width wrapper so the layout stretches on small screens (fixes centered narrow layout) */}
      <div className="w-full px-3 sm:px-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
          <h1 className="text-2xl font-bold text-gray-800">Document Management</h1>

          <button
            onClick={() => setShowCreateTopicModal(true)}
            className="bg-[#5D3FD3] text-white rounded whitespace-nowrap text-sm sm:text-base hover:bg-[#6d4fe4] focus:outline-none focus:ring-[#5D3FD3] transition px-4 py-2.5 font-medium flex items-center gap-2 shadow-sm"
          >
            <FiFolderPlus className="text-lg" />
            Create New Topic
          </button>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Upload Section */}
          <UploadFile
            topics={topics}
            selectedTopic={selectedTopic}
            setSelectedTopic={setSelectedTopic}
            file={file}
            setFile={setFile}
            isUploading={isUploading}
            uploadProgress={uploadProgress}
            uploadCanceled={uploadCanceled}
            handleAddDocument={handleAddDocument}
            cancelUpload={cancelUpload}
            docApi={docApi}
          />

          {/* Topics Table Section */}
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="lg:col-span-2 bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-5 border-b border-gray-200 gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-gray-700">All Topics</h2>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                    {filteredTopics.length} {filteredTopics.length === 1 ? "Topic" : "Topics"}
                  </span>
                  <button onClick={handleRefresh} className={`text-gray-500 hover:text-purple-600 transition ${refreshAnimation ? "animate-spin" : ""}`} title="Refresh topics">
                    <FaSync />
                  </button>
                </div>
              </div>

              <div className="flex items-center w-full sm:w-auto">
                <div className="relative w-full sm:w-56">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <FiSearch className="h-4 w-4 text-gray-400" />
                  </div>
                  <input 
                    type="text" 
                    placeholder="Search topics..." 
                    value={searchQuery} 
                    onChange={(e) => setSearchQuery(e.target.value)} 
                    className="pl-10 pr-4 py-2 border border-gray-300 rounded-md text-sm w-full focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent" 
                  />
                </div>
              </div>
            </div>

            {loading ? (
              <div className="flex justify-center items-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
              </div>
            ) : currentTopics.length === 0 ? (
              <div className="text-center py-10">
                <FaFolder className="mx-auto h-12 w-12 text-gray-400" />
                <h3 className="mt-2 text-sm font-medium text-gray-900">{searchQuery ? "No matching topics found" : "No topics"}</h3>
                <p className="mt-1 text-sm text-gray-500">{searchQuery ? "Try a different search term" : "Get started by creating a new topic."}</p>
                {!searchQuery && (
                  <div className="mt-6">
                    <button type="button" onClick={() => setShowCreateTopicModal(true)} className="bg-[#5D3FD3] text-white rounded whitespace-nowrap text-sm sm:text-base hover:bg-[#6d4fe4] focus:outline-none focus:ring-[#5D3FD3] transition px-4 py-2 font-medium inline-flex items-center shadow-sm">
                      <FaPlus className="mr-2 h-4 w-4" />
                      New Topic
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-max text-sm text-left">
                    <thead className="bg-gray-100">
                      <tr>
                        <th className="p-3 font-semibold text-gray-700 text-left">Topic</th>
                        <th className="p-3 font-semibold text-gray-700 text-left">File Count</th>
                        <th className="p-3 font-semibold text-gray-700 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y divide-gray-200 ${refreshAnimation ? "opacity-50 transition-opacity duration-300" : "opacity-100 transition-opacity duration-300"}`}>
                      {currentTopics.map((topic, index) => (
                        <motion.tr key={topic.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.05 }} className="hover:bg-gray-50 transition-colors">
                          <td className="p-3">
                            <div className="flex items-center gap-3 cursor-pointer group" onClick={() => handleTopicClick(topic)}>
                              <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center text-purple-600">
                                <FaFolder className="text-lg" />
                              </div>
                              <div>
                                <div className="font-medium text-gray-900 group-hover:text-purple-600 transition-colors">{topic.name}</div>
                                <div className="text-xs text-gray-500 cursor-pointer group-hover:text-purple-500 transition-colors">Click to view documents</div>
                              </div>
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="font-medium text-gray-700">{formatFileCount(topic.files)}</div>
                          </td>
                          <td className="p-3">
                            <div className="flex justify-center gap-2">
                              <button onClick={() => startEditingTopic(topic)} className="w-8 h-8 flex items-center justify-center text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded transition-colors border border-transparent hover:border-purple-200" title="Edit Topic">
                                <FaEdit className="w-4 h-4" />
                              </button>
                              <button onClick={() => handleDeleteTopic(topic)} className="w-8 h-8 flex items-center justify-center text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded transition-colors border border-transparent hover:border-purple-200" title="Delete Topic">
                                <FaTrash className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between p-4 border-t border-gray-200">
                    <div className="text-sm text-gray-700">
                      Showing <span className="font-medium">{(currentPage - 1) * topicsPerPage + 1}</span> to{" "}
                      <span className="font-medium">{Math.min(currentPage * topicsPerPage, filteredTopics.length)}</span> of <span className="font-medium">{filteredTopics.length}</span> topics
                    </div>
                    <div className="flex space-x-2">
                      <button onClick={() => paginate(currentPage - 1)} disabled={currentPage === 1} className="flex items-center px-3 py-1.5 text-sm border border-gray-300 rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                        <FaChevronLeft className="mr-1 h-3 w-3" />
                        Previous
                      </button>
                      <div className="flex space-x-1">
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((number) => (
                          <button key={number} onClick={() => paginate(number)} className={`px-3 py-1.5 text-sm border rounded-md transition-colors ${currentPage === number ? "border-[#5D3FD3] bg-[#5D3FD3] text-white" : "border-gray-300 text-gray-700 hover:bg-gray-50"}`}>
                            {number}
                          </button>
                        ))}
                      </div>
                      <button onClick={() => paginate(currentPage + 1)} disabled={currentPage === totalPages} className="flex items-center px-3 py-1.5 text-sm border border-gray-300 rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
                        Next
                        <FaChevronRight className="ml-1 h-3 w-3" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </div>
      </div>

      {/* Create Topic Modal */}
      <AnimatePresence>
        {showCreateTopicModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black bg-opacity-50 transition-opacity" onClick={() => setShowCreateTopicModal(false)}></div>

            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.2 }} className="relative bg-white rounded-xl shadow-xl max-w-md w-full mx-auto border border-gray-200">
              <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gradient-to-r from-purple-50 to-indigo-50">
                <div className="flex items-center space-x-3">
                  <div className="p-2 rounded-full bg-white text-purple-600 shadow-sm border border-gray-200">
                    <FiFolderPlus size={20} />
                  </div>
                  <h2 className="text-xl font-semibold text-gray-800">Create New Topic</h2>
                </div>
                <button onClick={() => setShowCreateTopicModal(false)} className="p-1 rounded-full hover:bg-white text-gray-500 hover:text-gray-700 transition-colors border border-transparent hover:border-gray-300">
                  <FaTimes size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateTopic} className="p-6">
                <div className="mb-5">
                  <label htmlFor="topic-name" className="block text-sm font-medium text-gray-700 mb-1.5">
                    Topic Name
                  </label>
                  <input id="topic-name" type="text" value={newTopicName} onChange={(e) => setNewTopicName(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all" placeholder="Enter topic name" autoFocus />
                </div>

                <div className="flex justify-end space-x-3">
                  <button type="button" onClick={() => setShowCreateTopicModal(false)} className="px-5 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                    Cancel
                  </button>
                  <button type="submit" disabled={isCreatingTopic} className="bg-[#5D3FD3] text-white rounded whitespace-nowrap text-sm hover:bg-[#6d4fe4] focus:outline-none focus:ring-[#5D3FD3] transition px-5 py-2.5 font-medium disabled:opacity-70 disabled:cursor-not-allowed">
                    {isCreatingTopic ? "Creating..." : "Create Topic"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Topic Modal */}
      <AnimatePresence>
        {editingTopic && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black bg-opacity-50 transition-opacity" onClick={() => setEditingTopic(null)}></div>

            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.2 }} className="relative bg-white rounded-xl shadow-xl max-w-md w-full mx-auto border border-gray-200">
              <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gradient-to-r from-purple-50 to-indigo-50">
                <div className="flex items-center space-x-3">
                  <div className="p-2 rounded-full bg-white text-purple-600 shadow-sm border border-gray-200">
                    <FaEdit size={20} />
                  </div>
                  <h2 className="text-xl font-semibold text-gray-800">Edit Topic</h2>
                </div>
                <button onClick={() => setEditingTopic(null)} className="p-1 rounded-full hover:bg-white text-gray-500 hover:text-gray-700 transition-colors border border-transparent hover:border-gray-300">
                  <FaTimes size={20} />
                </button>
              </div>

              <form onSubmit={handleEditTopic} className="p-6">
                <div className="mb-5">
                  <label htmlFor="edit-topic-name" className="block text-sm font-medium text-gray-700 mb-1.5">
                    Topic Name
                  </label>
                  <input id="edit-topic-name" type="text" value={editTopicName} onChange={(e) => setEditTopicName(e.target.value)} className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all" placeholder="Enter topic name" autoFocus />
                </div>

                <div className="flex justify-end space-x-3">
                  <button type="button" onClick={() => setEditingTopic(null)} className="px-5 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                    Cancel
                  </button>
                  <button type="submit" className="bg-[#5D3FD3] text-white rounded whitespace-nowrap text-sm hover:bg-[#6d4fe4] focus:outline-none focus:ring-[#5D3FD3] transition px-5 py-2.5 font-medium">
                    Update Topic
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Documents Popup */}
      <AnimatePresence>
        {selectedTopicForDocuments && (
          <DocumentsPopup
            topic={selectedTopicForDocuments}
            onClose={() => setSelectedTopicForDocuments(null)}
            onDocumentAction={() => {
            }}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}