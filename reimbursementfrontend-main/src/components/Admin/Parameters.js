import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { Search, Filter, X, ChevronDown, Edit, Trash2, Info, Loader2, Lock } from 'lucide-react';
import { useSelector } from 'react-redux'; // Import useSelector to access Redux state
import TableComponent from '../common/TableComponent';
import '../styles/Parameters.css';
import '../styles/ExtractionQueue.css'; // Keep existing styles
import '../styles/AdvancedFilter.css'; // NEW IMPORT for shared advanced filter styles
import { canUserEdit, canUserDelete } from '../../permissions'; // Import permission helpers

const Parameters = () => {
    const [parameters, setParameters] = useState([]);
    const [newParam, setNewParam] = useState({ key: '', value: '', description: '', apedge_group: '' });
    const [editingParam, setEditingParam] = useState(null);
    const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
    const [page, setPage] = useState(1);
    const [sortField, setSortField] = useState('created_at');
    const [sortAsc, setSortAsc] = useState(false);
    const [columnFilters, setColumnFilters] = useState({ key: '', value: '', description: '', apedge_group: '' });
    const [filters, setFilters] = useState({ key: '', value: '', apedge_group: '' });
    const [loadingParameters, setLoadingParameters] = useState(true);

    // State for custom confirmation modal
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [paramToDelete, setParamToDelete] = useState(null);

    // Get user from Redux store using useSelector
    const user = useSelector(state => state.auth.user);
    const tenantId = user?.tenantId;
    const userRole = user?.role;
    const token = user?.token;

    // Permissions for Parameters
    const canEditParameters = canUserEdit(userRole, 'parameters');
    const canDeleteParameters = canUserDelete(userRole, 'parameters');

    const editPermissionMessage = "You do not have permission to edit parameters.";
    const deletePermissionMessage = "You do not have permission to delete parameters.";

    const fetchTenantNames = useCallback(async (tenantIds) => {
        if (!tenantIds.length || !token) {
            return {};
        }

        try {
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

    const fetchParameters = useCallback(async () => {
        if (!user || !token) {
            console.log("User or token not found. Skipping parameters fetch.");
            setLoadingParameters(false);
            return;
        }

        let fetchUrl;
        const isSuperAdmin = userRole === 'super_admin';
        // Super admin does not have a tenant ID and should be able to view all parameters
        if (isSuperAdmin) {
            fetchUrl = '/api/v1/tables/ap_parameters';
        } else {
            // A regular tenant user can only see their own parameters
            fetchUrl = `/api/v1/tables/ap_parameters?tenant_id=eq.${tenantId}`;
        }
        
        try {
            const { data } = await axios.get(fetchUrl, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            let parametersWithTenantNames = data;
            if (isSuperAdmin) {
                const uniqueTenantIds = [...new Set(data.map(p => p.tenant_id))].filter(Boolean);
                const tenantNameMap = await fetchTenantNames(uniqueTenantIds);
                
                parametersWithTenantNames = data.map(param => ({
                    ...param,
                    tenant_name: param.tenant_id ? tenantNameMap[param.tenant_id] || 'N/A' : 'N/A'
                }));
            }
            setParameters(parametersWithTenantNames);
        } catch (error) {
            toast.error("Failed to fetch parameters.");
            console.error("Error fetching parameters:", error);
        } finally {
            setLoadingParameters(false);
        }
    }, [tenantId, user, userRole, token, fetchTenantNames]);

    useEffect(() => {
        if (user && token) { // Only fetch if user object and token are available
            fetchParameters();
        }
    }, [fetchParameters, user, token]);

    const handleInputChange = (e) => {
        // Both super_admin and tenant can edit, handled by canEditParameters
        if (!canEditParameters) { // Check permission before allowing input change
            toast.error(editPermissionMessage);
            return;
        }
        const { name, value } = e.target;
        if (editingParam) {
            setEditingParam({ ...editingParam, [name]: value });
        } else {
            setNewParam({ ...newParam, [name]: value });
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        const isSuperAdmin = userRole === 'super_admin';

        // Both super_admin and tenant can update, handled by canEditParameters
        if (!canEditParameters) { // Check edit permission before submission
            toast.error(editPermissionMessage);
            return;
        }
        
        if (!tenantId && !isSuperAdmin) {
            toast.error("Authentication information not found. Please log in again.");
            return;
        }

        const paramToSave = editingParam || newParam;
        if (!paramToSave.key) {
            toast.warn("Key is a required field.");
            return;
        }

        if (!editingParam && parameters.some(p => p.key === paramToSave.key)) {
            toast.error("This key already exists. Please use a unique key.");
            return;
        }

        // Create a new object for the API payload, excluding any UI-only fields like tenant_name
        const { tenant_name, ...payloadToSend } = paramToSave;
        
        try {
            const config = {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            };

            if (editingParam) {
                // For both super_admin and tenant, only filter by the primary key 'parameter_id'.
                // The backend will enforce role-based permissions based on the user's token.
                const patchUrl = `/api/v1/tables/ap_parameters?parameter_id=eq.${payloadToSend.parameter_id}`;

                // Exclude tenant_id from the patch payload as it's not a primary key field to filter on.
                const { tenant_id, ...patchPayload } = payloadToSend;
                await axios.patch(patchUrl, patchPayload, config);
                toast.success("Parameter updated successfully!");
                setEditingParam(null);
            } else {
                // Use separate payloads for super_admin and tenant for POST
                let postPayload = { ...payloadToSend };
                if (isSuperAdmin) {
                    // For super_admin, tenant_id should be null
                    postPayload.tenant_id = null;
                } else {
                    // For tenant, tenant_id is required
                    postPayload.tenant_id = tenantId;
                }
                await axios.post('/api/v1/tables/ap_parameters', [postPayload], config);
                toast.success("Parameter added successfully!");
            }
            setNewParam({ key: '', value: '', description: '', group: '' });
            fetchParameters();
        } catch (error) {
            toast.error("Failed to save parameter.");
            console.error("Error saving parameter:", error);
        }
    };

    const handleEdit = (param) => {
        // Both super_admin and tenant can edit, handled by canEditParameters
        if (!canEditParameters) { // Check edit permission before allowing edit mode
            toast.warn(editPermissionMessage);
            return;
        }
        setEditingParam(param);
        setNewParam({ key: '', value: '', description: '', group: '' });
    };

    const handleDeleteClick = (param) => {
        // Only super_admin can delete, handled by canDeleteParameters
        if (!canDeleteParameters) { // Check delete permission before opening modal
            toast.error(deletePermissionMessage);
            return;
        }
        setParamToDelete(param);
        setShowConfirmModal(true);
    };

    const confirmDelete = async () => {
        if (!paramToDelete) return;
        const isSuperAdmin = userRole === 'super_admin';

        // Only super_admin can delete, handled by canDeleteParameters
        if (!canDeleteParameters) { // Double-check permission before API call
            toast.error(deletePermissionMessage);
            setShowConfirmModal(false);
            return;
        }

        if (!token) {
            toast.error("Authentication information not found. Please log in again.");
            return;
        }
        try {
            // For both super_admin and tenant, only filter by the primary key 'parameter_id'.
            // The backend will enforce role-based permissions based on the user's token.
            let endpoint = `/api/v1/tables/ap_parameters?parameter_id=eq.${paramToDelete.parameter_id}`;
            await axios.delete(endpoint, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });
            toast.success("Parameter deleted successfully!");
            fetchParameters();
        } catch (error) {
            toast.error("Failed to delete parameter.");
            console.error("Error deleting parameter:", error);
        } finally {
            setShowConfirmModal(false);
            setParamToDelete(null);
        }
    };

    const cancelDelete = () => {
        setShowConfirmModal(false);
        setParamToDelete(null);
    };

    const clearAllFilters = () => {
        setFilters({ key: '', value: '', apedge_group: '' });
        setColumnFilters({ key: '', value: '', description: '', apedge_group: '' });
    };

    const filteredDocuments = useMemo(() => {
        return parameters.filter(p => {
            return (
                (filters.key ? p.key?.toLowerCase().includes(filters.key.toLowerCase()) : true) &&
                (filters.value ? p.value?.toLowerCase().includes(filters.value.toLowerCase()) : true) &&
                (filters.apedge_group ? p.apedge_group?.toLowerCase().includes(filters.group.toLowerCase()) : true)
            );
        });
    }, [parameters, filters]);

    const baseColumns = useMemo(() => [
        { key: 'key', header: 'Key', sortable: true, filterable: true },
        { key: 'value', header: 'Value', sortable: true, filterable: true },
        { key: 'description', header: 'Description', sortable: true, filterable: true },
        { key: 'apedge_group', header: 'Group', sortable: true, filterable: true },
        {
            key: 'updated_at',
            header: 'Updated On',
            sortable: true,
            filterable: false,
            render: (item) => {
                const date = new Date(item.updated_at);
                return date
                    ? date.toLocaleString('en-GB', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                    })
                    : 'N/A';
            }
        },
    ], []);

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
                    <div className="flex gap-2">
                        <button
                            className="edit-btn"
                            onClick={() => handleEdit(item)}
                            // Edit button is disabled if the user can't edit OR (is not a super_admin AND the parameter's tenant ID doesn't match the user's)
                            // This allows super_admin to edit any parameter and a tenant to edit only their own.
                            disabled={!canEditParameters || (userRole !== 'super_admin' && item.tenant_id !== tenantId)}
                            title={!canEditParameters || (userRole !== 'super_admin' && item.tenant_id !== tenantId) ? editPermissionMessage : "Edit Parameter"}
                        >
                            <Edit size={16} />
                        </button>
                        <button
                            className="delete-btn"
                            onClick={() => handleDeleteClick(item)}
                            // Delete button is disabled if the user can't delete OR (is not a super_admin AND the parameter's tenant ID doesn't match the user's)
                            // This allows super_admin to delete any parameter.
                            disabled={!canDeleteParameters || (userRole !== 'super_admin' && item.tenant_id !== tenantId)}
                            title={!canDeleteParameters || (userRole !== 'super_admin' && item.tenant_id !== tenantId) ? deletePermissionMessage : "Delete Parameter"}
                        >
                            <Trash2 size={16} />
                        </button>
                    </div>
                )
            }
        ];
    }, [columns, handleEdit, handleDeleteClick, canEditParameters, canDeleteParameters, editPermissionMessage, deletePermissionMessage, userRole, tenantId]);

    return (
        <div className="parameters-container">
            <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} newestOnTop={false} closeOnClick rtl={false} pauseOnFocusLoss draggable pauseOnHover />
            
            {/* Conditional render based on user authentication */}
            {!user ? (
                <div className="permission-denied-container">
                    <Lock size={48} className="permission-denied-icon" />
                    <h2 className="permission-denied-title">Permission Denied</h2>
                    <p className="permission-denied-message">Please log in to view this page.</p>
                </div>
            ) : (
                <>
                    <h1 className="parameters-header">Parameters</h1>
                    <div className="parameter-form-card">
                        <form onSubmit={handleSubmit}>
                            <div className="form-grid">
                                <div className="form-group">
                                    <label htmlFor="key">Key</label>
                                    <input
                                        type="text"
                                        id="key"
                                        name="key"
                                        placeholder="Enter unique key"
                                        value={editingParam ? editingParam.key : newParam.key}
                                        onChange={handleInputChange}
                                        required
                                        disabled={!!editingParam || !canEditParameters}
                                        title={!canEditParameters ? editPermissionMessage : (editingParam ? "Key cannot be changed for existing parameters" : "Enter a unique key for the parameter")}
                                    />
                                </div>
                                <div className="form-group">
                                    <label htmlFor="value">Value</label>
                                    <input
                                        type="text"
                                        id="value"
                                        name="value"
                                        placeholder="Enter value"
                                        value={editingParam ? editingParam.value : newParam.value}
                                        onChange={handleInputChange}
                                        required
                                        disabled={!canEditParameters}
                                        title={!canEditParameters ? editPermissionMessage : "Enter the value for the parameter"}
                                    />
                                </div>
                                <div className="form-group">
                                    <label htmlFor="description">Description</label>
                                    <input
                                        type="text"
                                        id="description"
                                        name="description"
                                        placeholder="Enter description"
                                        value={editingParam ? editingParam.description : newParam.description}
                                        onChange={handleInputChange}
                                        required
                                        disabled={!canEditParameters}
                                        title={!canEditParameters ? editPermissionMessage : "Enter a description for the parameter"}
                                    />
                                </div>
                                <div className="form-group">
                                    <label htmlFor="apedge_group">Group</label>
                                    <input
                                        type="text"
                                        id="apedge_group"
                                        name="apedge_group"
                                        placeholder="Enter group"
                                        value={editingParam ? editingParam.apedge_group : newParam.apedge_group}
                                        onChange={handleInputChange}
                                        required
                                        disabled={!canEditParameters}
                                        title={!canEditParameters ? editPermissionMessage : "Enter the group for the parameter"}
                                    />
                                </div>
                            </div>
                            <div className="form-actions">
                                <button
                                    type="submit"
                                    className="action-btn add-btn"
                                    disabled={!canEditParameters}
                                    title={!canEditParameters ? editPermissionMessage : (editingParam ? "Update the parameter" : "Add a new parameter")}
                                >
                                    {editingParam ? 'Update' : 'Add'}
                                </button>
                                {editingParam && (
                                    <button
                                        type="button"
                                        className="action-btn clear-btn"
                                        onClick={() => setEditingParam(null)}
                                        title="Cancel editing and clear form"
                                    >
                                        Cancel
                                    </button>
                                )}
                            </div>
                        </form>
                    </div>

                    <div className="queue-header" style={{ fontSize: '1.5rem', marginTop: '30px' }}>
                        Parameters List ({filteredDocuments.length} items)
                        <button
                            className="filter-toggle-btn"
                            onClick={() => setShowAdvancedFilter(!showAdvancedFilter)}
                            title="Toggle Advanced Filters"
                        >
                            <Filter size={18} className="mr-2" /> Advanced Filter <ChevronDown size={16} style={{transform: showAdvancedFilter ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease'}} />
                        </button>
                    </div>

                    {showAdvancedFilter && (
                        <div className="modal-overlay">
                            <div className="advanced-filter-panel">
                                <div className="advanced-filter-header">
                                    <h3><Filter size={20} /> Advanced Filters</h3>
                                    <button className="close-btn" onClick={() => setShowAdvancedFilter(false)} title="Close Filters">
                                        <X size={18} />
                                    </button>
                                </div>
                                <div className="advanced-filters-grid">
                                    <div className="filter-group">
                                        <label>Key</label>
                                        <input type="text" value={filters.key} onChange={e => setFilters({ ...filters, key: e.target.value })} title="Filter by key" />
                                    </div>
                                    <div className="filter-group">
                                        <label>Value</label>
                                        <input type="text" value={filters.value} onChange={e => setFilters({ ...filters, value: e.target.value })} title="Filter by value" />
                                    </div>
                                    <div className="filter-group">
                                        <label>Group</label>
                                        <input type="text" value={filters.apedge_group} onChange={e => setFilters({ ...filters, apedge_group: e.target.value })} title="Filter by group" />
                                    </div>
                                </div>
                                <div className="advanced-filter-actions">
                                    <button className="clear-btn" onClick={clearAllFilters} title="Clear all applied filters">Clear All Filters</button>
                                    <button className="apply-btn" onClick={() => setShowAdvancedFilter(false)} title="Apply selected filters">Apply Filters</button>
                                </div>
                            </div>
                        </div>
                    )}

                    {loadingParameters ? (
                        <div className="loading-state-container">
                            <Loader2 className="animate-spin" size={36} />
                            <p>Loading parameters...</p>
                        </div>
                    ) : (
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
                            emptyMessage="No parameters found."
                        />
                    )}

                    {showConfirmModal && paramToDelete && (
                        <div className="modal-overlay">
                            <div className="advanced-filter-panel">
                                <div className="advanced-filter-header">
                                    <Info size={20} className="text-yellow-500 mr-3" />
                                    <h3>Confirm Deletion</h3>
                                </div>
                                <p className="modal-body" style={{marginBottom: '20px', color: 'var(--gray-700)'}}>Are you sure you want to delete the parameter with Key: <span className="font-bold">{paramToDelete.key}</span>?</p>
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
                </>
            )}
            <ToastContainer />
        </div>
    );
};

export default Parameters;
