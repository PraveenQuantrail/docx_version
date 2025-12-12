import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    FaFolder,
    FaTimes,
    FaEdit,
    FaTrash,
    FaFilePdf,
    FaFileWord,
    FaFileAlt,
    FaDownload,
    FaFileCode,
    FaFilter,
} from "react-icons/fa";
import {
    FiFile,
    FiFileText,
    FiRefreshCw,
    FiSearch,
} from "react-icons/fi";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import { saveAs } from "file-saver";
import CustomSelect from "./CustomSelect";
import DocumentViewer from "./DocumentViewer";
import { docApi } from '../../utils/api';

// Format file size helper function
function formatFileSize(bytes) {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

// Helper: data URL to Blob
function dataUrlToBlob(dataUrl) {
    const byteString = atob(dataUrl.split(',')[1]);
    const mimeString = dataUrl.split(',')[0].split(':')[1].split(';')[0];
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
    }
    return new Blob([ab], { type: mimeString });
}

function DocumentsPopup({ topic, onClose, onDocumentAction }) {
    const [documents, setDocuments] = useState([]);
    const [selectedDocuments, setSelectedDocuments] = useState(new Set());
    const [editingDocument, setEditingDocument] = useState(null);
    const [newDocumentName, setNewDocumentName] = useState("");
    const [viewingDocument, setViewingDocument] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [filterType, setFilterType] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");

    // File type icons mapping
    const getFileIcon = (fileName) => {
        const ext = fileName.split(".").pop()?.toLowerCase();
        switch (ext) {
            case "pdf":
                return <FaFilePdf className="text-red-500 text-xl" />;
            case "docx":
                return <FaFileWord className="text-blue-500 text-xl" />;
            case "txt":
                return <FaFileAlt className="text-gray-500 text-xl" />;
            case "md":
                return <FiFileText className="text-blue-400 text-xl" />;
            case "html":
                return <FaFileCode className="text-orange-500 text-xl" />;
            default:
                return <FiFile className="text-gray-400 text-xl" />;
        }
    };

    const getFileType = (fileName) => {
        const ext = fileName.split(".").pop()?.toLowerCase();
        return ext ? ext.toUpperCase() : "Unknown";
    };

    // Memoized fetchDocuments so it can be safely used in useEffect dependencies
    const fetchDocuments = useCallback(async (page = 1) => {
        if (!topic?.id) {
            // reset if topic is not present
            setDocuments([]);
            setTotalPages(1);
            setCurrentPage(1);
            return;
        }
        try {
            setLoading(true);
            const data = await docApi.getTopicDocuments(topic.id, { page, limit: 10 });
            // Sort documents by uploaded_at in ascending order (oldest first)
            const sortedDocuments = (data.documents || []).sort((a, b) =>
                new Date(a.uploaded_at) - new Date(b.uploaded_at)
            );
            setDocuments(sortedDocuments);
            setTotalPages(data.totalPages || 1);
            setCurrentPage(page);
        } catch (error) {
            toast.error(error.message || 'Failed to fetch documents');
        } finally {
            setLoading(false);
        }
    }, [topic?.id]);

    // useEffect depends on topic?.id and fetchDocuments to satisfy eslint rules
    useEffect(() => {
        if (topic?.id) {
            fetchDocuments();
        } else {
            // Reset state when no topic
            setDocuments([]);
            setSelectedDocuments(new Set());
            setCurrentPage(1);
            setTotalPages(1);
        }
    }, [topic?.id, fetchDocuments]);

    const handleRefresh = async () => {
        setRefreshing(true);
        await fetchDocuments(currentPage);
        setRefreshing(false);
        toast.success("Documents refreshed successfully!");
    };

    const toggleSelectDocument = (docId) => {
        const newSelected = new Set(selectedDocuments);
        if (newSelected.has(docId)) {
            newSelected.delete(docId);
        } else {
            newSelected.add(docId);
        }
        setSelectedDocuments(newSelected);
    };

    // Filter documents based on type and search query
    const filteredDocuments = documents.filter(doc => {
        const fileType = doc.name.split('.').pop()?.toLowerCase();
        const matchesType = filterType === 'all' || fileType === filterType;
        const matchesSearch = doc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (doc.original_name || "").toLowerCase().includes(searchQuery.toLowerCase());
        return matchesType && matchesSearch;
    });

    const toggleSelectAll = () => {
        if (selectedDocuments.size === filteredDocuments.length && filteredDocuments.length > 0) {
            setSelectedDocuments(new Set());
        } else {
            setSelectedDocuments(new Set(filteredDocuments.map((doc) => doc.id)));
        }
    };

    const handleRename = async (e) => {
        e.preventDefault();
        if (!newDocumentName.trim()) {
            toast.error("Please enter a document name");
            return;
        }

        try {
            // Preserve file extension
            const oldExt = editingDocument.name.split(".").pop();
            const newName = newDocumentName.trim().endsWith(`.${oldExt}`)
                ? newDocumentName.trim()
                : `${newDocumentName.trim()}.${oldExt}`;

            await docApi.renameDocument(editingDocument.id, newName);

            setEditingDocument(null);
            setNewDocumentName("");
            await fetchDocuments(currentPage);
            toast.success("Document renamed successfully!");
        } catch (error) {
            toast.error(error.message || 'Failed to rename document');
        }
    };

    const handleDeleteDocument = async (docId) => {
        Swal.fire({
            title: "Are you sure?",
            text: "You won't be able to revert this!",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#d33",
            cancelButtonColor: "#5D3FD3",
            confirmButtonText: "Yes, delete it!",
        }).then(async (result) => {
            if (result.isConfirmed) {
                try {
                    await docApi.deleteDocument(docId);
                    setDocuments((prev) => prev.filter((doc) => doc.id !== docId));
                    setSelectedDocuments((prev) => {
                        const newSelected = new Set(prev);
                        newSelected.delete(docId);
                        return newSelected;
                    });
                    toast.success("Document deleted successfully!");
                    await fetchDocuments(currentPage);
                } catch (error) {
                    toast.error(error.message || 'Failed to delete document');
                }
            }
        });
    };

    const handleDeleteSelected = async () => {
        if (selectedDocuments.size === 0) {
            toast.warn("No documents selected");
            return;
        }

        Swal.fire({
            title: "Are you sure?",
            text: `You are about to delete ${selectedDocuments.size} document(s). This action cannot be undone.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#d33",
            cancelButtonColor: "#5D3FD3",
            confirmButtonText: "Yes, delete them!",
        }).then(async (result) => {
            if (result.isConfirmed) {
                try {
                    const deletePromises = Array.from(selectedDocuments).map(docId =>
                        docApi.deleteDocument(docId)
                    );
                    await Promise.all(deletePromises);

                    setDocuments((prev) => prev.filter((doc) => !selectedDocuments.has(doc.id)));
                    setSelectedDocuments(new Set());
                    await fetchDocuments(currentPage);
                    toast.success(`${selectedDocuments.size} document(s) deleted successfully!`);
                } catch (error) {
                    toast.error(error.message || 'Failed to delete documents');
                }
            }
        });
    };

    const handleViewDocument = async (document) => {
        try {
            const docData = await docApi.getDocument(document.id);
            setViewingDocument(docData.document);
        } catch (error) {
            toast.error(error.message || 'Failed to load document');
        }
    };

    const handleSaveDocument = async (docId, base64Data, fileName) => {
        try {
            await docApi.updateDocument(docId, { content: base64Data });
            await fetchDocuments(currentPage);
        } catch (error) {
            throw new Error(error.message || 'Failed to save document');
        }
    };

    const handleDownloadDocument = async (document) => {
        try {
            const docData = await docApi.getDocument(document.id);
            const blob = dataUrlToBlob(docData.document.data);
            saveAs(blob, document.name);
        } catch (error) {
            toast.error(error.message || 'Failed to download document');
        }
    };

    // File type filter options
    const fileTypeOptions = [
        { value: 'all', label: 'All Types' },
        { value: 'pdf', label: 'PDF' },
        { value: 'docx', label: 'DOCX' },
        { value: 'txt', label: 'TXT' },
        { value: 'md', label: 'MD' },
        { value: 'html', label: 'HTML' }
    ];

    useEffect(() => {
        const handleEsc = (e) => {
            if (e.key === "Escape") {
                if (viewingDocument) {
                    setViewingDocument(null);
                } else if (editingDocument) {
                    setEditingDocument(null);
                } else {
                    onClose();
                }
            }
        };

        window.addEventListener("keydown", handleEsc);
        return () => window.removeEventListener("keydown", handleEsc);
    }, [onClose, editingDocument, viewingDocument]);

    if (viewingDocument) {
        return (
            <DocumentViewer
                document={viewingDocument}
                onClose={() => setViewingDocument(null)}
                onSaveDocument={handleSaveDocument}
            />
        );
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-black bg-opacity-50 transition-opacity" onClick={onClose}></div>

            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.2 }}
                className="relative bg-white rounded-xl shadow-xl max-w-6xl w-full max-h-[90vh] overflow-hidden border border-gray-200"
            >
                <div className="flex justify-between items-center p-6 border-b border-gray-200 bg-gradient-to-r from-purple-50 to-indigo-50">
                    <div className="flex items-center space-x-3">
                        <div className="p-2 rounded-full bg-white text-purple-600 shadow-sm border border-gray-200">
                            <FaFolder size={20} />
                        </div>
                        <div>
                            <h2 className="text-xl font-semibold text-gray-800">{topic?.name} - Documents</h2>
                            <p className="text-sm text-gray-500">
                                {filteredDocuments.length} document(s) • {formatFileSize(filteredDocuments.reduce((total, doc) => total + (doc.size || 0), 0))}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={handleRefresh}
                            className={`p-2 rounded-full hover:bg-white text-gray-500 hover:text-purple-600 transition-colors border border-transparent hover:border-gray-300 ${refreshing ? "animate-spin" : ""}`}
                            title="Refresh documents"
                            disabled={refreshing}
                        >
                            <FiRefreshCw size={18} />
                        </button>
                        {selectedDocuments.size > 0 && (
                            <button
                                onClick={handleDeleteSelected}
                                className="flex items-center gap-2 px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors shadow-sm"
                            >
                                <FaTrash size={14} />
                                Delete Selected ({selectedDocuments.size})
                            </button>
                        )}
                        <button
                            onClick={onClose}
                            className="p-2 rounded-full hover:bg-white text-gray-500 hover:text-gray-700 transition-colors border border-transparent hover:border-gray-300"
                        >
                            <FaTimes size={20} />
                        </button>
                    </div>
                </div>

                {/* Filter and Search Controls */}
                <div className="flex flex-col sm:flex-row gap-4 p-4 border-b border-gray-200 bg-gray-50">
                    <div className="flex items-center gap-2 w-full sm:w-48">
                        <FaFilter className="text-gray-500" />
                        <CustomSelect
                            value={filterType}
                            onChange={setFilterType}
                            options={fileTypeOptions}
                            ariaLabel="Filter by file type"
                        />
                    </div>
                    <div className="flex-1">
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <FiSearch className="h-4 w-4 text-gray-400" />
                            </div>
                            <input
                                type="text"
                                placeholder="Search documents..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-10 pr-4 py-2 border border-gray-300 rounded-md text-sm w-full focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                            />
                        </div>
                    </div>
                </div>

                <div className="h-[calc(90vh-180px)] overflow-hidden flex flex-col">
                    {/* Documents Table */}
                    <div className="flex-1 overflow-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-gray-50 sticky top-0">
                                <tr>
                                    <th className="p-4">
                                        <input
                                            type="checkbox"
                                            checked={selectedDocuments.size === filteredDocuments.length && filteredDocuments.length > 0}
                                            onChange={toggleSelectAll}
                                            className="w-4 h-4 text-purple-600 bg-gray-100 border-gray-300 rounded focus:ring-purple-500"
                                        />
                                    </th>
                                    <th className="p-4 font-semibold text-gray-700">Name</th>
                                    <th className="p-4 font-semibold text-gray-700">Type</th>
                                    <th className="p-4 font-semibold text-gray-700">Size</th>
                                    <th className="p-4 font-semibold text-gray-700">Uploaded</th>
                                    <th className="p-4 font-semibold text-gray-700 text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {filteredDocuments.map((doc) => (
                                    <tr key={doc.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="p-4">
                                            <input
                                                type="checkbox"
                                                checked={selectedDocuments.has(doc.id)}
                                                onChange={() => toggleSelectDocument(doc.id)}
                                                className="w-4 h-4 text-purple-600 bg-gray-100 border-gray-300 rounded focus:ring-purple-500"
                                            />
                                        </td>
                                        <td className="p-4">
                                            <div
                                                className="flex items-center gap-3 cursor-pointer group"
                                                onClick={() => handleViewDocument(doc)}
                                            >
                                                <div className="flex-shrink-0">
                                                    {getFileIcon(doc.name)}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="font-medium text-gray-900 group-hover:text-purple-600 transition-colors truncate max-w-xs">
                                                        {doc.name}
                                                    </div>
                                                    <div className="text-xs text-gray-500 cursor-pointer group-hover:text-purple-500 transition-colors">
                                                        Click to view document
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                                {getFileType(doc.name)}
                                            </span>
                                        </td>
                                        <td className="p-4 text-gray-600">{formatFileSize(doc.size)}</td>
                                        <td className="p-4 text-gray-600">{formatDate(doc.uploaded_at)}</td>
                                        <td className="p-4">
                                            <div className="flex justify-center gap-2">
                                                <button
                                                    onClick={() => handleDownloadDocument(doc)}
                                                    className="w-8 h-8 flex items-center justify-center text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded transition-colors border border-transparent hover:border-purple-200"
                                                    title="Download Document"
                                                >
                                                    <FaDownload className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        setEditingDocument(doc);
                                                        // Remove extension for editing
                                                        const nameWithoutExt = doc.name.replace(/\.[^/.]+$/, "");
                                                        setNewDocumentName(nameWithoutExt);
                                                    }}
                                                    className="w-8 h-8 flex items-center justify-center text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded transition-colors border border-transparent hover:border-purple-200"
                                                    title="Rename Document"
                                                >
                                                    <FaEdit className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteDocument(doc.id)}
                                                    className="w-8 h-8 flex items-center justify-center text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded transition-colors border border-transparent hover:border-purple-200"
                                                    title="Delete Document"
                                                >
                                                    <FaTrash className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        {loading && (
                            <div className="flex justify-center items-center py-8">
                                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
                            </div>
                        )}

                        {filteredDocuments.length === 0 && !loading && (
                            <div className="text-center py-12">
                                <FaFolder className="mx-auto h-12 w-12 text-gray-400" />
                                <h3 className="mt-4 text-sm font-medium text-gray-900">No documents found</h3>
                                <p className="mt-1 text-sm text-gray-500">
                                    {searchQuery || filterType !== 'all'
                                        ? 'Try adjusting your search or filter criteria'
                                        : 'Get started by uploading a document.'}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <div className="border-t border-gray-200 px-6 py-4 bg-gray-50">
                            <div className="flex items-center justify-between">
                                <div className="text-sm text-gray-700">
                                    Page {currentPage} of {totalPages}
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => fetchDocuments(Math.max(1, currentPage - 1))}
                                        disabled={currentPage === 1}
                                        className="px-3 py-1 text-sm border border-gray-300 rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                                    >
                                        Previous
                                    </button>
                                    <button
                                        onClick={() => fetchDocuments(Math.min(totalPages, currentPage + 1))}
                                        disabled={currentPage === totalPages}
                                        className="px-3 py-1 text-sm border border-gray-300 rounded disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </motion.div>

            {/* Rename Document Modal */}
            <AnimatePresence>
                {editingDocument && (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
                        <div className="fixed inset-0 bg-black bg-opacity-50 transition-opacity" onClick={() => setEditingDocument(null)}></div>
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="relative bg-white rounded-xl shadow-xl max-w-md w-full mx-auto border border-gray-200"
                        >
                            <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gradient-to-r from-purple-50 to-indigo-50">
                                <div className="flex items-center space-x-3">
                                    <div className="p-2 rounded-full bg-white text-purple-600 shadow-sm border border-gray-200">
                                        <FaEdit size={20} />
                                    </div>
                                    <h2 className="text-xl font-semibold text-gray-800">Rename Document</h2>
                                </div>
                                <button
                                    onClick={() => setEditingDocument(null)}
                                    className="p-1 rounded-full hover:bg-white text-gray-500 hover:text-gray-700 transition-colors border border-transparent hover:border-gray-300"
                                >
                                    <FaTimes size={20} />
                                </button>
                            </div>

                            <form onSubmit={handleRename} className="p-6">
                                <div className="mb-5">
                                    <label htmlFor="document-name" className="block text-sm font-medium text-gray-700 mb-1.5">
                                        Document Name
                                    </label>
                                    <input
                                        id="document-name"
                                        type="text"
                                        value={newDocumentName}
                                        onChange={(e) => setNewDocumentName(e.target.value)}
                                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all"
                                        placeholder="Enter document name"
                                        autoFocus
                                    />
                                    <p className="mt-1 text-xs text-gray-500">
                                        File extension (.{editingDocument.name.split(".").pop()}) will be preserved
                                    </p>
                                </div>

                                <div className="flex justify-end space-x-3">
                                    <button
                                        type="button"
                                        onClick={() => setEditingDocument(null)}
                                        className="px-5 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="bg-purple-500 text-white rounded whitespace-nowrap text-sm hover:bg-purple-600 focus:outline-none focus:ring-purple-500 transition px-5 py-2.5 font-medium"
                                    >
                                        Rename
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}

export default DocumentsPopup;