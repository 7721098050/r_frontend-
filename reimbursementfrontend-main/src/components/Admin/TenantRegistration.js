import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { Building, Mail, Phone, Lock, User, KeyRound, XCircle, Plus, Info, Edit, Power } from 'lucide-react';
import TableComponent from '../common/TableComponent';
import '../styles/TenantRegistration.css';
import '../styles/AdvancedFilter.css';
import classNames from 'classnames';
import { canUserEdit } from '../../permissions';
import CryptoJS from 'crypto-js';
import { useSelector } from 'react-redux';

const TenantRegistration = () => {
    // State for the form to add/edit a tenant
    const [formData, setFormData] = useState({
        userName: '',
        email: '',
        contact: '',
        password: '',
        isActive: true, // New state for active status
    });
    // State for loading indicators
    const [loading, setLoading] = useState(false);
    // State to control the visibility of the "Add Tenant" modal
    const [showAddTenantModal, setShowAddTenantModal] = useState(false);
    // State to store the list of tenants fetched from the backend
    const [tenants, setTenants] = useState([]);
    // State to track if we are editing an existing tenant (stores tenant_id)
    const [editingTenantId, setEditingTenantId] = useState(null);
    // State to store the tenant whose status we are changing
    const [tenantToChangeStatus, setTenantToChangeStatus] = useState(null);

    // TableComponent states
    const [page, setPage] = useState(1);
    const [sortField, setSortField] = useState('tenant_name');
    const [sortAsc, setSortAsc] = useState(true);
    const [columnFilters, setColumnFilters] = useState({ tenant_name: '', tenant_id: '' });

    // Get user from Redux store using useSelector
    const user = useSelector(state => state.auth.user);
    const userRole = user?.role;
    const token = user?.token;

    // Permissions for Tenant Registration
    const canEditTenantRegistration = canUserEdit(userRole, 'tenant_registration');
    const editPermissionDeniedMessage = "You do not have permission to manage Tenant Registration.";

    // Helper function to get current time as an ISO-like string representing LOCAL time.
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

    // Fetch tenants from the backend
    const fetchTenants = useCallback(async () => {
        if (!token) {
            console.log("Token not found. Skipping tenant fetch.");
            setLoading(false);
            return;
        }

        setLoading(true);
        try {
            // Fetch all tenants from the ap_tenants table
            const { data: tenantData } = await axios.get('/api/v1/tables/ap_tenants', {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            // For each tenant, fetch the corresponding `is_active` status from the `ap_users` table
            const tenantsWithStatus = await Promise.all(tenantData.map(async (tenant) => {
                const { data: userData } = await axios.get(`/api/v1/tables/ap_users?tenant_id=eq.${tenant.tenant_id}&user_role=eq.tenant&select=is_active`, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });
                const isActive = userData.length > 0 ? userData[0].is_active : false;
                return { ...tenant, is_active: isActive };
            }));

            setTenants(tenantsWithStatus);
        } catch (error) {
            toast.error("Failed to fetch tenants.");
            console.error("Error fetching tenants:", error);
        } finally {
            setLoading(false);
        }
    }, [token]);

    // Effect hook to fetch tenants on component mount
    useEffect(() => {
        if (token) {
            fetchTenants();
        }
    }, [fetchTenants, token]);

    // Handle input changes for the form fields
    const handleChange = (e) => {
        if (!canEditTenantRegistration) {
            toast.error(editPermissionDeniedMessage);
            return;
        }
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    // Reset form data and close modal
    const resetFormAndCloseModal = () => {
        setFormData({
            userName: '',
            email: '',
            contact: '',
            password: '',
            isActive: true,
        });
        setEditingTenantId(null);
        setShowAddTenantModal(false);
    };

    // Handle the submission of the new tenant registration or update form
    const handleSubmitTenantForm = async (e) => {
        e.preventDefault();
        setLoading(true);

        if (!canEditTenantRegistration) {
            toast.error(editPermissionDeniedMessage);
            setLoading(false);
            return;
        }

        if (!token) {
            toast.error("Authentication information not found. Please log in again.");
            setLoading(false);
            return;
        }

        try {
            if (editingTenantId) {
                // --- Update Existing Tenant using PATCH ---
                // 1. Update tenant in 'ap_tenants' table (partial update) using userName as the new tenant_name
                await axios.patch(`/api/v1/tables/ap_tenants?tenant_id=eq.${editingTenantId}`, {
                    tenant_name: formData.userName,
                }, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });

                // 2. Update the associated admin user in 'ap_users' table using PATCH
                const { data: users } = await axios.get(`/api/v1/tables/ap_users?tenant_id=eq.${editingTenantId}&user_role=eq.tenant`, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });
                const adminUser = users[0];

                if (adminUser) {
                    const userPayload = {
                        user_name: formData.userName,
                        contact: formData.contact,
                        is_active: formData.isActive, // Update user status to match form status
                        updated_at: getCurrentTimeISOString(),
                    };
                    if (formData.password) {
                        userPayload.user_password = CryptoJS.SHA256(formData.password).toString();
                    }
                    await axios.patch(`/api/v1/tables/ap_users?id=eq.${adminUser.id}`, userPayload, {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    });
                } else {
                    console.warn(`No admin user found for tenant ID: ${editingTenantId}. User details not updated.`);
                }

                toast.success('Tenant and admin user updated successfully!');
            } else {
                // --- Register New Tenant ---
                // Check if a tenant with this name already exists before creating.
                const existingTenants = await axios.get(`/api/v1/tables/ap_tenants?tenant_name=eq.${formData.userName}`, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });
                if (existingTenants.data && existingTenants.data.length > 0) {
                    toast.error("A tenant with this name already exists. Please use a different name.");
                    setLoading(false);
                    return;
                }

                let tenantId;
                const tenantResponse = await axios.post('/api/v1/tables/ap_tenants', {
                    tenant_name: formData.userName
                }, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });

                const newTenant = tenantResponse.data;
                tenantId = newTenant?.tenant_id || newTenant?.id;

                if (!tenantId) {
                    // Fallback to fetching the newly created tenant ID if the POST response doesn't return it
                    const getTenantRes = await axios.get(`/api/v1/tables/ap_tenants?tenant_name=${encodeURIComponent(formData.userName)}`, {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    });
                    const getResponseData = getTenantRes.data;
                    if (Array.isArray(getResponseData) && getResponseData.length > 0) {
                        tenantId = getResponseData[0]?.tenant_id || getResponseData[0]?.id;
                    } else if (typeof getResponseData === 'object' && getResponseData !== null) {
                        tenantId = getResponseData?.tenant_id || getResponseData?.id;
                    }
                }

                if (!tenantId) {
                    toast.error('Tenant created, but no ID could be retrieved from the server. Please check backend responses.');
                    setLoading(false);
                    return;
                }

                const hashedPassword = CryptoJS.SHA256(formData.password).toString();
                const userPayload = {
                    email: formData.email,
                    contact: formData.contact,
                    user_password: hashedPassword,
                    user_role: 'tenant_admin',
                    tenant_id: tenantId,
                    user_name: formData.userName, // Use userName for the user record
                    is_active: formData.isActive,
                    created_at: getCurrentTimeISOString(),
                    updated_at: getCurrentTimeISOString(),
                };

                await axios.post('/api/v1/tables/ap_users', userPayload, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });
                toast.success('Tenant and admin user registered successfully!');
            }

            resetFormAndCloseModal();
            fetchTenants();
        } catch (error) {
            console.error('Operation error:', error);
            let errorMessage = 'An unexpected error occurred during operation.';
            if (error.response && error.response.data && error.response.data.message) {
                errorMessage = error.response.data.message;
            } else if (error.message) {
                errorMessage = error.message;
            }
            toast.error(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    // Handle edit button click
    const handleEditTenant = useCallback(async (tenant) => {
        if (!canEditTenantRegistration) {
            toast.error(editPermissionDeniedMessage);
            return;
        }
        setLoading(true);
        try {
            const { data: users } = await axios.get(`/api/v1/tables/ap_users?tenant_id=eq.${tenant.tenant_id}&user_role=eq.tenant`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });
            const adminUser = users[0];

            if (adminUser) {
                setFormData({
                    userName: adminUser.user_name, // Populate userName from the user record
                    email: adminUser.email,
                    contact: adminUser.contact,
                    password: '',
                    isActive: adminUser.is_active,
                });
                setEditingTenantId(tenant.tenant_id);
                setShowAddTenantModal(true);
            } else {
                toast.error("Admin user not found for this tenant.");
                console.error("Admin user not found for tenant:", tenant);
            }
        } catch (error) {
            toast.error("Failed to load tenant details for editing.");
            console.error("Error fetching admin user for edit:", error);
        } finally {
            setLoading(false);
        }
    }, [canEditTenantRegistration, editPermissionDeniedMessage, token]);

    // Handle status change button click
    const handleChangeTenantStatus = async (tenant) => {
        if (!canEditTenantRegistration) {
            toast.error(editPermissionDeniedMessage);
            return;
        }
        setLoading(true);
        try {
            const newStatus = !tenant.is_active;

            // Fetch all users for the given tenant
            const { data: usersToUpdate } = await axios.get(`/api/v1/tables/ap_users?tenant_id=eq.${tenant.tenant_id}`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            // Update each user individually
            const updatePromises = usersToUpdate.map(user =>
                axios.patch(`/api/v1/tables/ap_users?id=eq.${user.id}`, { is_active: newStatus }, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                })
            );

            await Promise.all(updatePromises);
            
            // Optimistically update the local state for a smoother UI
            const updatedTenants = tenants.map(t =>
                t.tenant_id === tenant.tenant_id ? { ...t, is_active: newStatus } : t
            );
            setTenants(updatedTenants);

            toast.success(`Tenant and associated users set to ${newStatus ? 'Active' : 'Inactive'}!`);
        } catch (error) {
            console.error("Error changing tenant status:", error);
            const originalStatus = !tenant.is_active;
            setTenants(tenants.map(t =>
                t.tenant_id === tenant.tenant_id ? { ...t, is_active: originalStatus } : t
            ));
            toast.error("Failed to update tenant status.");
        } finally {
            setLoading(false);
        }
    };


    // Columns definition for the TableComponent
    const tenantTableColumns = useMemo(() => [
        { key: 'tenant_id', header: 'Tenant ID', sortable: true, filterable: true, filterType: 'number' },
        { key: 'tenant_name', header: 'Tenant Name', sortable: true, filterable: true },
        {
            key: 'is_active',
            header: 'Status',
            sortable: true,
            render: (item) => (
                <span className={`status-badge ${item.is_active ? 'active' : 'inactive'}`}>
                    {item.is_active ? 'Active' : 'Inactive'}
                </span>
            )
        },
        {
            key: 'actions',
            header: 'Actions',
            render: (item) => (
                <div className="table-actions">
                    <button
                        className="action-icon-button"
                        onClick={() => handleEditTenant(item)}
                        title={!canEditTenantRegistration ? editPermissionDeniedMessage : "Edit Tenant"}
                        disabled={!canEditTenantRegistration}
                    >
                        <Edit size={16} color="#4f46e5" />
                    </button>
                    <button
                        className="action-icon-button"
                        onClick={() => handleChangeTenantStatus(item)}
                        title={!canEditTenantRegistration ? editPermissionDeniedMessage : `Set to ${item.is_active ? 'Inactive' : 'Active'}`}
                        disabled={!canEditTenantRegistration}
                    >
                        <Power size={16} color={item.is_active ? "#10b981" : "#ef4444"} />
                    </button>
                </div>
            )
        }
    ], [handleEditTenant, handleChangeTenantStatus, canEditTenantRegistration, editPermissionDeniedMessage]);

    // Filtered tenants for the table
    const filteredTenants = useMemo(() => {
        let result = [...tenants];

        // Apply column filters
        result = result.filter(tenant => {
            return tenantTableColumns.every(col => {
                const filterValue = columnFilters[col.key];
                if (!filterValue) return true;

                const itemValue = tenant[col.key];
                if (col.filterType === 'number') {
                    return String(itemValue).includes(String(filterValue));
                }
                return String(itemValue).toLowerCase().includes(String(filterValue).toLowerCase());
            });
        });

        return result;
    }, [tenants, columnFilters, tenantTableColumns]);

    // Effect hook to manage body scroll when modal is open
    useEffect(() => {
        if (showAddTenantModal) {
            document.body.classList.add('modal-open');
        } else {
            document.body.classList.remove('modal-open');
        }
        // Cleanup function
        return () => {
            document.body.classList.remove('modal-open');
        };
    }, [showAddTenantModal]);

    return (
        <div className="tenant-registration-container">
            <div className="tenant-registration-header">
                <h1 className="masters-header">Tenant Management</h1>
                <button
                    className="add-tenant-btn"
                    onClick={() => { setEditingTenantId(null); setShowAddTenantModal(true); }}
                    disabled={!canEditTenantRegistration}
                    title={!canEditTenantRegistration ? editPermissionDeniedMessage : "Register a new tenant"}
                >
                    <Plus size={18} /> Add Tenant
                </button>
            </div>

            {/* Tenant List Table */}
            <div className="card table-card">
                <h2 className="text-xl font-semibold text-gray-800 mb-4">Registered Tenants</h2>
                <TableComponent
                    data={filteredTenants}
                    columns={tenantTableColumns}
                    columnFilters={columnFilters}
                    setColumnFilters={setColumnFilters}
                    sortField={sortField}
                    setSortField={setSortField}
                    sortAsc={sortAsc}
                    setSortAsc={setSortAsc}
                    page={page}
                    setPage={setPage}
                    emptyMessage="No tenants registered yet."
                    pageSize={10}
                />
            </div>

            {/* Add/Edit Tenant Modal */}
            {showAddTenantModal && (
                <div className={classNames("modal-backdrop", { "visible": showAddTenantModal })} onClick={() => resetFormAndCloseModal()}>
                    <div className="advanced-filter-panel" onClick={(e) => e.stopPropagation()}>
                        <div className="advanced-filter-header">
                            <KeyRound size={24} className="header-icon" />
                            <h3 className="card-title">{editingTenantId ? 'Edit Tenant' : 'Register New Tenant'}</h3>
                            <button className="close-btn" onClick={() => resetFormAndCloseModal()} title="Close form">
                                <XCircle size={18} />
                            </button>
                        </div>
                        <form onSubmit={handleSubmitTenantForm} className="registration-form">
                            <div className="form-fields-grid">
                                {/* User Name (for the initial admin user, also serves as the tenant name) */}
                                <div className="form-group">
                                    <label htmlFor="userName">
                                        <Building size={16} /> Tenant / User Name
                                    </label>
                                    <input
                                        type="text"
                                        id="userName"
                                        name="userName"
                                        value={formData.userName}
                                        onChange={handleChange}
                                        placeholder="Enter Tenant / User Name"
                                        required
                                        disabled={!canEditTenantRegistration}
                                        title={!canEditTenantRegistration ? editPermissionDeniedMessage : "Enter the tenant/admin user's name"}
                                    />
                                </div>

                                {/* Email (for the initial admin user) */}
                                <div className="form-group">
                                    <label htmlFor="email">
                                        <Mail size={16} /> Email
                                    </label>
                                    <input
                                        type="email"
                                        id="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleChange}
                                        placeholder="Enter Email ID"
                                        required
                                        disabled={!canEditTenantRegistration}
                                        title={!canEditTenantRegistration ? editPermissionDeniedMessage : "Enter the admin user's email"}
                                    />
                                </div>

                                {/* Contact (for the initial admin user) */}
                                <div className="form-group">
                                    <label htmlFor="contact">
                                        <Phone size={16} /> Contact
                                    </label>
                                    <input
                                        type="tel"
                                        id="contact"
                                        name="contact"
                                        value={formData.contact}
                                        onChange={handleChange}
                                        placeholder="Enter Contact Number"
                                        required
                                        disabled={!canEditTenantRegistration}
                                        title={!canEditTenantRegistration ? editPermissionDeniedMessage : "Enter the admin user's contact number"}
                                    />
                                </div>

                                {/* Password (for the initial admin user, optional for edit) */}
                                <div className="form-group">
                                    <label htmlFor="password">
                                        <Lock size={16} /> Password {editingTenantId && "(Leave blank to keep current)"}
                                    </label>
                                    <input
                                        type="password"
                                        id="password"
                                        name="password"
                                        value={formData.password}
                                        onChange={handleChange}
                                        placeholder={editingTenantId ? "Leave blank to keep current" : "Enter Password"}
                                        required={!editingTenantId}
                                        disabled={!canEditTenantRegistration}
                                        title={!canEditTenantRegistration ? editPermissionDeniedMessage : "Enter password (leave blank to keep current when editing)"}
                                    />
                                </div>
                                {/* Status Toggle */}
                                <div className="form-group">
                                    <label htmlFor="isActive">
                                        <Info size={16} /> Status
                                    </label>
                                    <div className="status-toggle-wrapper">
                                        <input
                                            type="checkbox"
                                            id="isActive"
                                            name="isActive"
                                            checked={formData.isActive}
                                            onChange={handleChange}
                                            disabled={!canEditTenantRegistration}
                                        />
                                        <label htmlFor="isActive" className="toggle-label">
                                            {formData.isActive ? 'Active' : 'Inactive'}
                                        </label>
                                    </div>
                                </div>
                            </div> {/* End of form-fields-grid */}

                            <button
                                type="submit"
                                className="submit-btn"
                                disabled={loading || !canEditTenantRegistration}
                                title={!canEditTenantRegistration ? editPermissionDeniedMessage : (editingTenantId ? "Update tenant details" : "Register new tenant")}
                            >
                                {loading ? (editingTenantId ? 'Updating...' : 'Registering...') : (editingTenantId ? 'Update Tenant' : 'Register Tenant')}
                            </button>
                        </form>
                    </div>
                </div>
            )}
            <ToastContainer />
        </div>
    );
};

export default TenantRegistration;
