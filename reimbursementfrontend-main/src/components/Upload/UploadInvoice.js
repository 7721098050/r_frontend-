import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
    Upload,
    X,
    FileText,
    Image,
    AlertCircle,
    CheckCircle,
    Eye,
    Lock,
} from 'lucide-react';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useSelector } from 'react-redux';

import { canUserView, canUserEdit } from '../../permissions';
import '../styles/UploadInvoice.css';

const UploadInvoice = () => {
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const [uploadProgress, setUploadProgress] = useState({});
    const fileInputRef = useRef(null);
    const navigate = useNavigate();

    const user = useSelector(state => state.auth.user);
    const token = user?.token;

    const MAX_FILE_SIZE_MB = 10;
    const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

    const hasViewPermission = user ? canUserView(user.role, '/source') : false;
    const hasUploadPermission = user ? canUserEdit(user.role, 'upload_document') : false;

    useEffect(() => {}, [user]);

    const validateFile = (file) => {
        const allowedTypes = [
            'application/pdf',
            'image/jpeg',
            'image/jpg',
            'image/png',
        ];
        const errors = [];

        if (!allowedTypes.includes(file.type)) {
            errors.push(
                'Invalid file type. Only PDF, JPG, JPEG, and PNG files are allowed.'
            );
        }

        if (file.size > MAX_FILE_SIZE_BYTES) {
            errors.push(`File size exceeds ${MAX_FILE_SIZE_MB}MB limit.`);
        }

        return errors;
    };

    const handleFileSelect = (selectedFiles) => {
        if (!hasUploadPermission) {
            toast.error('You do not have permission to upload files.');
            return;
        }

        const newFiles = Array.from(selectedFiles)
            .filter((file) =>
                ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'].includes(file.type)
            )
            .map((file) => {
                const errors = validateFile(file);
                return {
                    id: Math.random().toString(36).substr(2, 9),
                    file,
                    name: file.name,
                    size: file.size,
                    type: file.type,
                    errors,
                    preview: file.type.startsWith('image/')
                        ? URL.createObjectURL(file)
                        : null,
                    status: errors.length > 0 ? 'error' : 'ready',
                };
            });

        setFiles((prev) => [...prev, ...newFiles]);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragOver(false);
        if (hasUploadPermission) {
            const droppedFiles = e.dataTransfer.files;
            handleFileSelect(droppedFiles);
        }
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        if (hasUploadPermission) {
            setDragOver(true);
        }
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        setDragOver(false);
    };

    const removeFile = (fileId) => {
        setFiles((prev) => {
            const updatedFiles = prev.filter((f) => f.id !== fileId);
            const fileToRemove = prev.find((f) => f.id === fileId);
            if (fileToRemove?.preview) {
                URL.revokeObjectURL(fileToRemove.preview);
            }
            return updatedFiles;
        });
    };

    const formatFileSize = (bytes) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const getFileIcon = (type) => {
        if (type === 'application/pdf')
            return <FileText className="file-icon pdf" />;
        if (type.startsWith('image/')) return <Image className="file-icon image" />;
        return <FileText className="file-icon default" />;
    };

    const handleUpload = async () => {
        const validFiles = files.filter((f) => f.errors.length === 0);

        if (validFiles.length === 0) {
            toast.warn('⚠️ Please select at least one valid file.');
            return;
        }

        setLoading(true);
        if (!user || !token) {
            toast.error("User not authenticated or token missing. Please log in.");
            setLoading(false);
            return;
        }

        const userId = user.user_id;
        const tenantId = user.tenantId;

        let allUploadsSuccessful = true;
        let successfulFileCount = 0;

        for (let fileData of validFiles) {
            setUploadProgress((prev) => ({ ...prev, [fileData.id]: 0 }));

            const formData = new FormData();
            formData.append('file', fileData.file);
            formData.append('tenant_id', tenantId);

            const uploadInterval = setInterval(() => {
                setUploadProgress((prev) => {
                    const current = prev[fileData.id] || 0;
                    if (current >= 90) {
                        clearInterval(uploadInterval);
                        return prev;
                    }
                    return { ...prev, [fileData.id]: current + 10 };
                });
            }, 200);

            let uploadedInvoice = null;
            try {
                const uploadRes = await axios.post('/api/uploaddoc', formData, {
                    headers: { 
                        'Content-Type': 'multipart/form-data',
                        Authorization: `Bearer ${token}`,
                    },
                    onUploadProgress: (e) => {
                        const percent = Math.round((e.loaded * 100) / e.total);
                        setUploadProgress((prev) => ({ ...prev, [fileData.id]: percent }));
                    },
                });
                uploadedInvoice = uploadRes.data;
                console.log('Upload response:', uploadedInvoice);
            } catch (uploadErr) {
                console.error(`❌ File upload to /api/uploaddoc failed for ${fileData.name}:`, uploadErr);
                setFiles((prev) =>
                    prev.map((f) =>
                        f.id === fileData.id
                            ? { ...f, status: 'error', errors: [...f.errors, 'File upload failed.'] }
                            : f
                    )
                );
                setUploadProgress((prev) => ({ ...prev, [fileData.id]: 0 }));
                allUploadsSuccessful = false;
                toast.error(`❌ Failed to upload file: ${fileData.name}`);
                continue;
            } finally {
                clearInterval(uploadInterval);
            }

            try {
                await axios.post('/api/v1/tables/ap_documents', {
                    tenant_id: tenantId,
                    user_id: userId,
                    file_path:
                        uploadedInvoice.filepath ||
                        uploadedInvoice.filename ||
                        uploadedInvoice.path,
                    status: 'Processing',
                    stage: 'New',
                    doc_type: 'Invoice',
                    input_source: 'Manual',
                    docedge_id: uploadedInvoice.id,
                    contents: null,
                    tokens: null,
                    error_desc: null,
                    created_by: userId,
                    updated_by: userId,                
                }, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });

                setUploadProgress((prev) => ({ ...prev, [fileData.id]: 100 }));
                setFiles((prev) =>
                    prev.map((f) =>
                        f.id === fileData.id ? { ...f, status: 'uploaded' } : f
                    )
                );
                successfulFileCount++;

            } catch (dbSaveErr) {
                console.error(`❌ Database save to ap_documents failed for ${fileData.name}:`, dbSaveErr);
                setFiles((prev) =>
                    prev.map((f) =>
                        f.id === fileData.id
                            ? {
                                ...f,
                                status: 'error',
                                errors: [...f.errors, 'Failed to record in database.'],
                            }
                            : f
                    )
                );
                allUploadsSuccessful = false;
                toast.error(`❌ Failed to record file ${fileData.name} in database.`);
            }
        }

        setLoading(false);

        if (allUploadsSuccessful && successfulFileCount > 0) {
            toast.success('All selected files uploaded and processed!');
            setTimeout(() => navigate('/invoice_queue'), 2000);
        } else if (successfulFileCount > 0 && !allUploadsSuccessful) {
            toast.warn('⚠️ Some files uploaded, but others encountered errors. Please review.');
        } else {
            toast.error('❌ All selected files failed to upload or process. Please try again.');
        }
    };

    const openFileInput = () => {
        if (hasUploadPermission) {
            fileInputRef.current?.click();
        }
    };

    const isUploadDisabled = !hasUploadPermission;

    if (!user) {
        return null;
    }

    return (
        <div className="upload-invoice-container">
            {hasViewPermission ? (
                <div className="upload-content-wrapper">
                    <div className="upload-header">
                        <h1 className="upload-title">Upload Invoice</h1>
                        <p className="upload-subtitle">
                            Upload invoice files like PDF, JPG, JPEG, or PNG (Max size:{' '}
                            {MAX_FILE_SIZE_MB}MB)
                        </p>
                    </div>

                    <div className="upload-card">
                        <div
                            className={`upload-dropzone ${dragOver ? 'drag-over' : ''} ${isUploadDisabled ? 'permission-disabled' : ''}`}
                            onDrop={handleDrop}
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onClick={openFileInput}
                        >
                            <Upload className="upload-icon" />
                            <h3 className="upload-dropzone-title">Drag & drop files here</h3>
                            <p className="upload-dropzone-text">or click to browse</p>

                            <button
                                type="button"
                                className={`upload-browse-btn ${isUploadDisabled ? 'disabled' : ''}`}
                                disabled={isUploadDisabled}
                            >
                                Choose Files
                            </button>

                            <input
                                ref={fileInputRef}
                                type="file"
                                multiple
                                accept=".pdf,.jpg,.jpeg,.png"
                                onChange={(e) => handleFileSelect(e.target.files)}
                                className="upload-file-input"
                                disabled={isUploadDisabled}
                            />
                        </div>
                    </div>

                    {files.length > 0 && (
                        <div className="file-list-card">
                            <h3 className="file-list-title">Selected Files ({files.length})</h3>

                            <div className="file-grid">
                                {files.map((fileData) => (
                                    <div
                                        key={fileData.id}
                                        className={`file-card ${fileData.status}`}
                                    >
                                        <div className="file-thumbnail">
                                            {fileData.preview ? (
                                                <img
                                                    src={fileData.preview}
                                                    alt={fileData.name}
                                                    className="thumbnail-image"
                                                />
                                            ) : (
                                                getFileIcon(fileData.type)
                                            )}
                                        </div>
                                        <div className="file-meta">
                                            <p className="file-name" title={fileData.name}>
                                                {fileData.name}
                                            </p>
                                            <p className="file-size">{formatFileSize(fileData.size)}</p>
                                            {fileData.status === 'error' && (
                                                <span className="file-status error">Error</span>
                                            )}
                                            {fileData.status === 'uploaded' && (
                                                <span className="file-status uploaded">Uploaded</span>
                                            )}
                                            {fileData.status === 'ready' && (
                                                <span className="file-status ready">Ready</span>
                                            )}
                                        </div>
                                        <button
                                            onClick={() => removeFile(fileData.id)}
                                            className="remove-btn"
                                            disabled={loading || isUploadDisabled}
                                        >
                                            <X size={16} />
                                        </button>
                                        {fileData.errors.length > 0 && (
                                            <div className="file-errors">
                                                {fileData.errors.map((error, index) => (
                                                    <p key={index} className="error-message">
                                                        <AlertCircle size={14} className="error-icon" /> {error}
                                                    </p>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>

                            <div className="upload-button-container">
                                <button
                                    onClick={handleUpload}
                                    disabled={
                                        loading ||
                                        files.filter((f) => f.errors.length === 0).length === 0 ||
                                        isUploadDisabled
                                    }
                                    className={`upload-submit-btn ${
                                        (loading ||
                                            files.filter((f) => f.errors.length === 0).length === 0 ||
                                            isUploadDisabled)
                                            ? 'disabled'
                                            : 'active'
                                    }`}
                                    type="button"
                                >
                                    {loading
                                        ? 'Uploading...'
                                        : `Upload ${
                                            files.filter((f) => f.errors.length === 0).length
                                        } Files`}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                <div className="permission-denied-container">
                    <Lock size={48} className="permission-denied-icon" />
                    <h2 className="permission-denied-title">Permission Denied</h2>
                    <p className="permission-denied-message">You do not have access to this page. Please contact your administrator if you believe this is an error.</p>
                </div>
            )}
            <ToastContainer />
        </div>
    );
};

export default UploadInvoice;
