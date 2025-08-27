import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { Search, Filter, X, ChevronDown, Download, Eye, FileText, Edit, Trash2, Info, Loader2, Lock } from 'lucide-react';
import { useSelector } from 'react-redux';
import TableComponent from '../common/TableComponent';
import ViewDocumentModal from '../View/ViewDocumentModal';
import '../styles/Masters.css';
import '../styles/UploadInvoice.css';
import '../styles/ExtractionQueue.css'
import '../styles/AdvancedFilter.css';
import classNames from 'classnames';
import { canUserEdit, canUserDelete } from '../../permissions';

const Masters = () => {
    const [masters, setMasters] = useState([]);
    const [currentMaster, setCurrentMaster] = useState({ master_id: null, key: '', description: '', file_path: '' });
    const [file, setFile] = useState(null);
    const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
    const [page, setPage] = useState(1);
    const [sortField, setSortField] = useState('created_at');
    const [sortAsc, setSortAsc] = useState(false);
    const [columnFilters, setColumnFilters] = useState({ key: '', description: '', file_path: '' });
    const [filters, setFilters] = useState({ key: '' });
    const [modalOpen, setModalOpen] = useState(false);
    const [docUrl, setDocUrl] = useState('');
    const [docFileName, setDocFileName] = useState('');
    const [loadingMasters, setLoadingMasters] = useState(true);

    const [showConfirmDeleteModal, setShowConfirmDeleteModal] = useState(false);
    const [masterToDelete, setMasterToDelete] = useState(null);

    // Get user from Redux store using useSelector
    const user = useSelector(state => state.auth.user);
    const tenantId = user?.tenantId;
    const userId = user?.id; // Corrected: Use user.id for created_by/updated_by
    const userRole = user?.role;
    const token = user?.token; // Get the token from the user object

    const canEditMasters = canUserEdit(userRole, 'masters');
    const canDeleteMasters = canUserDelete(userRole, 'masters');

    const editPermissionDeniedMessage = "You do not have permission to edit Masters.";
    const deletePermissionDeniedMessage = "You do not have permission to delete Masters.";

    const getCurrentTimeISOString = () => {
        const now = new Date();
        const year = now.getFullYear();
        const month = (now.getMonth() + 1).toString().padStart(2, '0');
        const day = now.getDate().toString().padStart(2, '0');
        const hours = now.getHours().toString().padStart(2, '0');
        const minutes = now.getMinutes().toString().padStart(2, '0');
        const seconds = now.getSeconds().toString().padStart(2, '0');
        const milliseconds = now.getMilliseconds().toString().padStart(3, '0');
        return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}.${milliseconds}`;
    };

    useEffect(() => {
        if (showAdvancedFilter || modalOpen || showConfirmDeleteModal) {
            document.body.classList.add('modal-open');
        } else {
            document.body.classList.remove('modal-open');
        }
        return () => {
            document.body.classList.remove('modal-open');
        };
    }, [showAdvancedFilter, modalOpen, showConfirmDeleteModal]);

    const cleanFileName = useCallback((fullPath) => {
        if (!fullPath) return '—';
        const parts = fullPath.split('/');
        let fileNameWithExtension = parts.pop();
        if (!fileNameWithExtension) return '—';

        const lastDotIndex = fileNameWithExtension.lastIndexOf('.');
        let fileNameWithoutExtension = fileNameWithExtension;
        let extension = '';

        if (lastDotIndex > 0) {
            fileNameWithoutExtension = fileNameWithExtension.substring(0, lastDotIndex);
            extension = fileNameWithExtension.substring(lastDotIndex);
        }

        const uuidRegex = /([_-]?[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/g;
        let cleanedFileName = fileNameWithoutExtension.replace(uuidRegex, '');
        cleanedFileName = cleanedFileName.replace(/^[_-]+|[_-]+$/g, '');

        if (cleanedFileName === '') {
            return 'Document' + extension;
        }

        return cleanedFileName + extension;
    }, []);

    const fetchTenantNames = useCallback(async (tenantIds) => {
        if (!tenantIds.length || !token) {
            return {};
        }

        try {
            // Fetch tenant details for the unique tenant IDs
            const tenantPromises = tenantIds.map(id =>
                axios.get(`/api/v1/tables/ap_tenants?tenant_id=eq.${id}`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
            );
            const tenantResponses = await Promise.all(tenantPromises);
            const tenantNameMap = {};
            tenantResponses.forEach(res => {
                const tenant = res.data[0];
                if (tenant) {
                    tenantNameMap[tenant.tenant_id] = tenant.tenant_name;
                }
            });
            return tenantNameMap;
        } catch (error) {
            console.error("Failed to fetch tenant names:", error);
            toast.error("Failed to load some tenant names.");
            return {};
        }
    }, [token]);

    const fetchMasters = useCallback(async () => {
        if (!user || !token) {
            console.log("User or token not found. Skipping masters fetch.");
            setLoadingMasters(false);
            return;
        }

        let fetchUrl;
        const isSuperAdmin = userRole === 'super_admin';

        if (isSuperAdmin) {
            fetchUrl = '/api/v1/tables/ap_masters';
        } else {
            fetchUrl = `/api/v1/tables/ap_masters?tenant_id=eq.${tenantId}`;
        }

        try {
            const { data } = await axios.get(fetchUrl,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            let mastersWithTenantNames = data;
            if (isSuperAdmin) {
                const uniqueTenantIds = [...new Set(data.map(m => m.tenant_id))].filter(Boolean);
                const tenantNameMap = await fetchTenantNames(uniqueTenantIds);

                mastersWithTenantNames = data.map(master => ({
                    ...master,
                    tenant_name: master.tenant_id ? tenantNameMap[master.tenant_id] || 'N/A' : 'N/A'
                }));
            }

            setMasters(mastersWithTenantNames);
        } catch (error) {
            toast.error("Failed to fetch masters.");
            console.error("Error fetching masters:", error);
        } finally {
            setLoadingMasters(false);
        }
    }, [tenantId, user, userRole, token, fetchTenantNames]);

    useEffect(() => {
        if (user && token) { // Only fetch masters if user data and token are available
            fetchMasters();
        }
    }, [fetchMasters, user, token]); // Add 'user' and 'token' to the dependency array

    const handleInputChange = (e) => {
        if (!canEditMasters) {
            toast.error(editPermissionDeniedMessage);
            return;
        }
        const { name, value } = e.target;
        setCurrentMaster({ ...currentMaster, [name]: value });
    };

    const handleFileChange = (e) => {
        if (!canEditMasters) {
            toast.error(editPermissionDeniedMessage);
            return;
        }
        setFile(e.target.files[0]);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const isSuperAdmin = userRole === 'super_admin';

        if (!canEditMasters) {
            toast.error(editPermissionDeniedMessage);
            return;
        }

        if (!token) {
            toast.error("Authentication information not found. Please log in again.");
            return;
        }

        const masterDataToSave = { ...currentMaster };
        let method = 'post';

        if (masterDataToSave.master_id) {
            method = 'patch';
        } else {
            if (!masterDataToSave.key || !file) {
                toast.warn("Key and File are required fields.");
                return;
            }
            if (masters.some(m => m.key === masterDataToSave.key)) {
                toast.error("This key already exists. Please choose a different key.");
                return;
            }
        }

        let fileUploadPath = null;
        if (file) {
            const formData = new FormData();
            formData.append('file', file);
            // Append tenant_id to the form data for the file upload API if not a super_admin
            if (!isSuperAdmin) {
                formData.append('tenant_id', tenantId);
            }
            try {
                const uploadRes = await axios.post('/api/uploaddoc', formData, {
                    headers: {
                        'Content-Type': 'multipart/form-data',
                        Authorization: `Bearer ${token}`
                    },
                });
                const uploadedFileData = uploadRes.data;
                if (!uploadedFileData || !uploadedFileData.filepath) {
                    toast.error("File upload successful, but no file path returned from server.");
                    return;
                }
                fileUploadPath = uploadedFileData.filepath;
            } catch (uploadError) {
                toast.error("Failed to upload file.");
                if (uploadError.response && uploadError.response.data && uploadError.response.data.message) {
                    toast.error(`Upload Error: ${uploadError.response.data.message}`);
                }
                return;
            }
        } else if (!masterDataToSave.master_id && !file) {
            toast.warn("File is required for new master.");
            return;
        }

        try {
            // Corrected: Use userId for the updated_by field
            masterDataToSave.updated_at = getCurrentTimeISOString();
            masterDataToSave.updated_by = userId;
            if (fileUploadPath) {
                masterDataToSave.file_path = fileUploadPath;
            }

            const config = {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            };

            // Filter out the tenant_name field from the payload, as it's for display only
            const { tenant_name, ...payloadToSend } = masterDataToSave;

            if (method === 'post') {
                // Bug fix: Explicitly remove master_id from the payload for new records,
                // as the database will auto-generate it.
                const { master_id, ...postPayload } = payloadToSend;
                // Corrected: Use userId for the created_by field
                let postPayloadWithTenant = { ...postPayload, created_at: getCurrentTimeISOString(), created_by: userId };
                // Use different logic for super_admin vs tenant for POST requests
                if (isSuperAdmin) {
                    // For super_admin, tenant_id should be null
                    postPayloadWithTenant.tenant_id = null;
                } else {
                    // For tenant, tenant_id is required
                    postPayloadWithTenant.tenant_id = tenantId;
                }
                await axios.post('/api/v1/tables/ap_masters', [postPayloadWithTenant], config);
                toast.success("Master created successfully!");
            } else { // method === 'patch'
                // Bug fix: The backend requires a filter on the primary key, which is a composite key
                // (master_id, tenant_id). The original code was adding tenant_id to the URL
                // for non-super-admins, which was leading to a 400 Bad Request error.
                // The fix is to use a simplified URL with only master_id, letting the backend
                // handle the authorization based on the user's token.
                const patchUrl = `/api/v1/tables/ap_masters?master_id=eq.${masterDataToSave.master_id}`;
                // Do not include tenant_id in the PATCH payload body
                const { tenant_id, ...patchPayload } = payloadToSend;
                await axios.patch(patchUrl, patchPayload, config);
                toast.success("Master updated successfully!");
            }

            setCurrentMaster({ master_id: null, key: '', description: '', file_path: '' });
            setFile(null);
            if (document.getElementById('file-input')) {
                document.getElementById('file-input').value = '';
            }
            fetchMasters();
        } catch (error) {
            toast.error(`Failed to ${currentMaster.master_id ? 'update' : 'create'} master.`);
            if (error.response && error.response.data && error.response.data.message) {
                toast.error(`Error: ${error.response.data.message}`);
            }
        }
    };

    const handleEdit = (master) => {
        // Both super_admin and tenant can edit, handled by canEditMasters
        if (!canEditMasters) {
            toast.error(editPermissionDeniedMessage);
            return;
        }
        setCurrentMaster({ ...master });
        setFile(null);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleCancelEdit = () => {
        setCurrentMaster({ master_id: null, key: '', description: '', file_path: '' });
        setFile(null);
        if (document.getElementById('file-input')) {
            document.getElementById('file-input').value = '';
        }
    };

    const handleDeleteClick = (master) => {
        // Only super_admin can delete, handled by canDeleteMasters
        if (!canDeleteMasters) {
            toast.error(deletePermissionDeniedMessage);
            return;
        }
        setMasterToDelete(master);
        setShowConfirmDeleteModal(true);
    };

    const confirmDelete = async () => {
        if (!masterToDelete) return;
        const isSuperAdmin = userRole === 'super_admin';

        if (!canDeleteMasters) {
            toast.error(deletePermissionDeniedMessage);
            setShowConfirmDeleteModal(false);
            return;
        }

        if (!token) {
            toast.error("Authentication information not found. Please log in again.");
            return;
        }
        try {
            // Bug fix: Similar to PATCH, the DELETE request should not include the
            // tenant_id in the URL filter because the backend handles it.
            const endpoint = `/api/v1/tables/ap_masters?master_id=eq.${masterToDelete.master_id}`;
            await axios.delete(endpoint, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });
            toast.success("Master deleted successfully!");
            fetchMasters();
        } catch (error) {
            toast.error("Failed to delete master.");
            if (error.response && error.response.data && error.response.data.message) {
                toast.error(`Error: ${error.response.data.message}`);
            }
        } finally {
            setShowConfirmDeleteModal(false);
            setMasterToDelete(null);
        }
    };

    const cancelDelete = () => {
        setShowConfirmDeleteModal(false);
        setMasterToDelete(null);
    };

    const openViewer = (filePath) => {
        setDocUrl(`/api/${filePath}`);
        setDocFileName(cleanFileName(filePath));
        setModalOpen(true);
    };

    const downloadFile = (filePath, key) => {
        const link = document.createElement('a');
        link.href = `/api/${filePath}`;
        link.setAttribute('download', cleanFileName(filePath) || key || 'download');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const clearAllFilters = () => {
        setFilters({ key: '' });
        setColumnFilters({ key: '', description: '', file_path: '' });
    };

    const filteredDocuments = useMemo(() => {
        return masters.filter(m => {
            const matchesMainFilter = filters.key ? m.key?.toLowerCase().includes(filters.key.toLowerCase()) : true;
            const matchesColumnFilters =
                (columnFilters.key ? m.key?.toLowerCase().includes(columnFilters.key.toLowerCase()) : true) &&
                (columnFilters.description ? m.description?.toLowerCase().includes(columnFilters.description.toLowerCase()) : true) &&
                (columnFilters.file_path ? cleanFileName(m.file_path)?.toLowerCase().includes(columnFilters.file_path.toLowerCase()) : true);
            return matchesMainFilter && matchesColumnFilters;
        });
    }, [masters, filters, columnFilters, cleanFileName]);

    const formatDate = (isoString) => {
        if (!isoString) return '—';
        const date = new Date(isoString);
        return date.toLocaleString('en-GB', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        });
    };

    const baseColumns = useMemo(() => [
        { key: 'key', header: 'Key', sortable: true, filterable: true },
        {
            key: 'file_path',
            header: <><FileText size={14} /> File Name</>,
            sortable: true,
            filterable: true,
            render: (item) => (
                <span title={item.file_path}>
                    {cleanFileName(item.file_path)}
                </span>
            )
        },
        { key: 'description', header: 'Description', sortable: true, filterable: true },
        {
            key: 'updated_at',
            header: 'Updated On',
            sortable: true,
            filterable: false,
            render: (item) => formatDate(item.updated_at)
        },
    ], [cleanFileName]);

    // Add Tenant Name column if user is super_admin
    const tenantColumn = useMemo(() => ({
        key: 'tenant_name',
        header: 'Tenant Name',
        sortable: true,
        filterable: true,
        render: (item) => item.tenant_name || 'N/A'
    }), []);

    // Combine base columns with the tenant column if applicable
    const columns = useMemo(() => {
        if (userRole === 'super_admin') {
            // Find the correct position for the new column, e.g., after the Key column
            const keyIndex = baseColumns.findIndex(col => col.key === 'key');
            if (keyIndex !== -1) {
                return [...baseColumns.slice(0, keyIndex + 1), tenantColumn, ...baseColumns.slice(keyIndex + 1)];
            }
            return [tenantColumn, ...baseColumns];
        }
        return baseColumns;
    }, [userRole, baseColumns, tenantColumn]);

    // Add actions column at the end
    const columnsWithActions = useMemo(() => {
        return [...columns,
        {
            key: 'actions',
            header: 'Actions',
            render: (item) => (
                <div className="table-actions">
                    <button className="action-icon-button" onClick={() => openViewer(item.file_path)} title="View Master File">
                        <Eye size={16} />
                    </button>
                    <button
                        className="action-icon-button"
                        onClick={() => handleEdit(item)}
                        // Edit button is disabled if the user can't edit OR (is not a super_admin AND the master's tenant ID doesn't match the user's)
                        // This allows super_admin to edit any master and a tenant to edit only their own.
                        disabled={!canEditMasters || (userRole !== 'super_admin' && item.tenant_id !== tenantId)}
                        title={!canEditMasters || (userRole !== 'super_admin' && item.tenant_id !== tenantId) ? editPermissionDeniedMessage : "Edit Master"}
                    >
                        <Edit size={16} color="#4f46e5" />
                    </button>
                    <button
                        className="action-icon-button"
                        onClick={() => handleDeleteClick(item)}
                        // Delete button is disabled if the user can't delete OR (is not a super_admin AND the master's tenant ID doesn't match the user's)
                        // This allows super_admin to delete any master.
                        disabled={!canDeleteMasters || (userRole !== 'super_admin' && item.tenant_id !== tenantId)}
                        title={!canDeleteMasters || (userRole !== 'super_admin' && item.tenant_id !== tenantId) ? deletePermissionDeniedMessage : "Delete Master"}
                    >
                        <Trash2 size={16} color="#ef4444" />
                    </button>
                    <button className="action-icon-button" onClick={() => downloadFile(item.file_path, item.key)} title="Download Master File">
                        <Download size={16} />
                    </button>
                </div>
            )
        }
        ];
    }, [columns, openViewer, handleEdit, handleDeleteClick, downloadFile, canEditMasters, canDeleteMasters, editPermissionDeniedMessage, deletePermissionDeniedMessage, userRole, tenantId]);


    // Handle initial loading state where user is not yet in Redux store
    if (!user) {
        return (
            <div className="masters-page-container">
                <div className="loading-message">
                    Loading user data...
                </div>
            </div>
        );
    }

    return (
        <div className="masters-page-container">
            <h1 className="masters-header">Masters</h1>

            {/* Form to add new Master / Edit Existing Master */}
            <div className="card">
                <h2 className="text-xl font-semibold text-gray-800 mb-4">
                    {currentMaster.master_id ? 'Edit Master' : 'Add New Master'}
                </h2>
                <form onSubmit={handleSubmit}>
                    <div className="form-grid">
                        <div className="form-group key-group">
                            <label htmlFor="key">Key</label>
                            <input
                                type="text"
                                id="key"
                                name="key"
                                value={currentMaster.key}
                                onChange={handleInputChange}
                                required
                                disabled={!!currentMaster.master_id || !canEditMasters}
                                placeholder="Enter master key"
                                title={!canEditMasters ? editPermissionDeniedMessage : (currentMaster.master_id ? "Key cannot be changed for existing masters" : "Enter a unique key for the master")}
                            />
                        </div>

                        <div className="form-group file-upload-group">
                            <label htmlFor="file-input">
                                {currentMaster.master_id ? 'Replace File (.xls, .xlsx, .csv)' : 'Upload File (.xls, .xlsx, .csv)'}
                            </label>
                            <input
                                type="file"
                                id="file-input"
                                onChange={handleFileChange}
                                accept=".xls,.xlsx,.csv"
                                disabled={!canEditMasters}
                                title={!canEditMasters ? editPermissionDeniedMessage : "Upload or replace master file (XLS, XLSX, CSV)"}
                            />
                            {currentMaster.file_path && !file && (
                                <p className="current-file-text">Current File: {cleanFileName(currentMaster.file_path)}</p>
                            )}
                            {file && (
                                <p className="selected-file-text">Selected: {file.name}</p>
                            )}
                        </div>
                        <div className="form-group description-group">
                            <label htmlFor="description">Description</label>
                            <input
                                type="text"
                                id="description"
                                name="description"
                                value={currentMaster.description}
                                onChange={handleInputChange}
                                placeholder="Enter description (optional)"
                                disabled={!canEditMasters}
                                title={!canEditMasters ? editPermissionDeniedMessage : "Enter description for the master"}
                            />
                        </div>
                        <div className="form-group upload-button-group">
                            <button
                                type="submit"
                                className="upload-button"
                                disabled={!canEditMasters}
                                title={!canEditMasters ? editPermissionDeniedMessage : (currentMaster.master_id ? "Update the master record" : "Upload a new master file")}
                            >
                                {currentMaster.master_id ? 'Update Master' : 'Upload Master'}
                            </button>
                            {currentMaster.master_id && (
                                <button type="button" className="cancel-button" onClick={handleCancelEdit}>
                                    Cancel Edit
                                </button>
                            )}
                        </div>
                    </div>
                </form>
            </div>

            {/* Masters List Header and Filter Toggle */}
            <div className="masters-list-header">
                <span>Masters List ({filteredDocuments.length} items)</span>
                <button className="filter-toggle-btn" onClick={() => setShowAdvancedFilter(true)} title="Open advanced filters">
                    <Filter size={18} /> Advanced Filter
                    <ChevronDown size={16} className={classNames("chevron-icon", { "rotate": showAdvancedFilter })} />
                </button>
            </div>

            {/* Advanced Filter Panel (as a Modal) */}
            {showAdvancedFilter && (
                <div className={classNames("modal-backdrop", { "visible": showAdvancedFilter })} onClick={() => setShowAdvancedFilter(false)}>
                    <div className="advanced-filter-panel" onClick={(e) => e.stopPropagation()}>
                        <div className="advanced-filter-header">
                            <h3><Filter size={20} /> Advanced Filters</h3>
                            <button className="close-btn" onClick={() => setShowAdvancedFilter(false)} title="Close filters">
                                <X size={18} />
                            </button>
                        </div>
                        <div className="advanced-filter-grid">
                            <div className="filter-group">
                                <label htmlFor="filter-key">Key</label>
                                <input type="text" id="filter-key" value={filters.key} onChange={e => setFilters({ ...filters, key: e.target.value })} placeholder="Filter by key" title="Filter masters by key" />
                            </div>
                        </div>
                        <div className="advanced-filter-actions">
                            <button className="clear-btn" onClick={clearAllFilters} title="Clear all applied filters">Clear All Filters</button>
                            <button className="apply-btn" onClick={() => setShowAdvancedFilter(false)} title="Apply filters">Apply Filters</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Table Component for Masters List */}
            <TableComponent
                data={filteredDocuments}
                columns={columnsWithActions}
                columnFilters={columnFilters}
                setColumnFilters={setColumnFilters}
                sortField={sortField}
                setSortField={setSortField}
                sortAsc={sortAsc}
                setSortAsc={setSortAsc}
                page={page}
                setPage={setPage}
                emptyMessage="No masters found."
            />

            {/* Document Viewer Modal */}
            <ViewDocumentModal
                isOpen={modalOpen}
                onRequestClose={() => setModalOpen(false)}
                fileUrl={docUrl}
                fileName={docFileName}
            />

            {/* Confirmation Modal for Delete */}
            {showConfirmDeleteModal && masterToDelete && (
                <div className={classNames("modal-backdrop", { "visible": showConfirmDeleteModal })} onClick={cancelDelete}>
                    <div className="advanced-filter-panel" onClick={(e) => e.stopPropagation()}>
                        <div className="advanced-filter-header">
                            <Info size={20} className="text-yellow-500 mr-3" />
                            <h3>Confirm Deletion</h3>
                        </div>
                        <p className="modal-body" style={{ marginBottom: '20px', color: 'var(--gray-700)' }}>Are you sure you want to delete the master with Key: <span className="font-bold">{masterToDelete.key}</span>?</p>
                        <div className="advanced-filter-actions">
                            <button
                                className="clear-btn"
                                onClick={cancelDelete}
                            >
                                Cancel
                            </button>
                            <button
                                className="apply-btn"
                                onClick={confirmDelete}
                            >
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Masters;
