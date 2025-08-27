import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import axios from 'axios';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { Mail, Phone, Lock, User, KeyRound, XCircle, Plus, Info, Edit, Power, ShieldCheck, ShieldOff, Upload, Download, AlertTriangle, Trash2 } from 'lucide-react';
import { useSelector } from 'react-redux';
import TableComponent from '../common/TableComponent';
import '../styles/AdvancedFilter.css';
import '../styles/UserTable.css';
import classNames from 'classnames';
import { canUserEdit, canUserDelete } from '../../permissions'; // Assuming these are external utility functions
import CryptoJS from 'crypto-js';
import * as XLSX from 'xlsx';

/**
 * Main component for managing users.
 * It provides features for viewing, adding, editing, and bulk-registering users.
 */
const UserTable = () => {
    // --- State Variables ---
    const [showAddEditModal, setShowAddEditModal] = useState(false);
    const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);
    const [showBulkRegistrationSummary, setShowBulkRegistrationSummary] = useState(false);
    const [showConfirmDeleteModal, setShowConfirmDeleteModal] = useState(false);
    const [accountUserToDelete, setAccountUserToDelete] = useState(null);
    const [showPassword, setShowPassword] = useState(false);
    const [editingAccountUser, setEditingAccountUser] = useState(null);
    const [loading, setLoading] = useState(false);

    const [accountUsers, setAccountUsers] = useState([]);
    const [loadingAccountUsers, setLoadingAccountUsers] = useState(true);
    const [errorAccountUsers, setErrorAccountUsers] = useState(null);

    const [uploadedUsers, setUploadedUsers] = useState([]);
    const [validUsers, setValidUsers] = useState([]);
    const [invalidUsers, setInvalidUsers] = useState([]);
    const [bulkUploadLoading, setBulkUploadLoading] = useState(false);
    const [bulkUploadErrors, setBulkUploadErrors] = useState(null);
    const [isProcessingFile, setIsProcessingFile] = useState(false);
    const [bulkRegistrationSummary, setBulkRegistrationSummary] = useState({
        registeredCount: 0,
        updatedCount: 0,
        skippedList: [],
        errorsList: [],
    });

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        password: '',
        role: '',
        isActive: true,
    });

    // State for table filtering and sorting
    const [page, setPage] = useState(1);
    const [sortField, setSortField] = useState('user_name');
    const [sortAsc, setSortAsc] = useState(true);
    const [columnFilters, setColumnFilters] = useState({
        id: '',
        user_name: '',
        contact: '',
        email: '',
        user_role: ''
    });

    // Ref for the file input element in the bulk upload modal
    const fileInputRef = useRef(null);

    // Memoized list of available roles for the current user's context
    const AVAILABLE_ROLES = useMemo(() => ['account_user', 'account_manager'], []);

    // Retrieve user and tenant information from the Redux store
    const user = useSelector(state => state.auth.user);
    const tenantId = user?.tenantId;
    const userRole = user?.role;
    const token = user?.token;
    const userId = user?.id;

    const isSuperAdmin = userRole === 'super_admin';
    const canEditUsers = canUserEdit(userRole, 'all_users');
    const canDeleteUsers = canUserDelete(userRole, 'all_users');
    const editPermissionDeniedMessage = "You do not have permission to manage users.";
    const deletePermissionDeniedMessage = "You do not have permission to delete users.";

    // Utility function to get the current time in ISO format
    const getCurrentTimeISOString = () => {
        return new Date().toISOString();
    };

    // --- Effects & Callbacks ---

    // Set default Authorization header for all axios requests on component mount
    useEffect(() => {
        if (token) {
            axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
        } else {
            delete axios.defaults.headers.common['Authorization'];
        }
    }, [token]);

    // Fetches tenant names based on a list of tenant IDs (for super_admin)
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

    // Fetches the list of account_users from the API
    const fetchAccountUsers = useCallback(async () => {
        if (!user || !token) {
            setErrorAccountUsers('User or token not found in Redux store. Please log in.');
            setLoadingAccountUsers(false);
            return;
        }

        setLoadingAccountUsers(true);
        setErrorAccountUsers(null);
        let fetchUrl;
        if (isSuperAdmin) {
            fetchUrl = `/api/v1/tables/ap_users?select=*,is_active`;
        } else {
            const rolesToFetch = AVAILABLE_ROLES.join(',');
            fetchUrl = `/api/v1/tables/ap_users?tenant_id=eq.${tenantId}&user_role=in.(${rolesToFetch})&select=*,is_active`;
        }

        try {
            const response = await axios.get(fetchUrl, {
                headers: { Authorization: `Bearer ${token}` }
            });

            let accountUsersData = response.data;
            if (isSuperAdmin) {
                const uniqueTenantIds = [...new Set(accountUsersData.map(c => c.tenant_id))].filter(Boolean);
                const tenantNameMap = await fetchTenantNames(uniqueTenantIds);
                accountUsersData = accountUsersData.map(accountUser => ({
                    ...accountUser,
                    tenant_name: accountUser.tenant_id ? tenantNameMap[accountUser.tenant_id] || 'N/A' : 'N/A'
                }));
            }
            setAccountUsers(accountUsersData);
        } catch (error) {
            console.error('Error fetching account_users:', error);
            let errorMessage = error.response?.data?.message || error.message || 'Failed to fetch account_users.';
            setErrorAccountUsers(errorMessage);
            toast.error(errorMessage);
        } finally {
            setLoadingAccountUsers(false);
        }
    }, [tenantId, user, isSuperAdmin, AVAILABLE_ROLES, token, fetchTenantNames]);

    // Fetches account_users data when the component mounts or dependencies change
    useEffect(() => {
        if (user && token) {
            fetchAccountUsers();
        }
    }, [fetchAccountUsers, user, token]);

    // Updates form data when a user is selected for editing
    useEffect(() => {
        if (editingAccountUser) {
            setFormData({
                name: editingAccountUser.user_name || '',
                email: editingAccountUser.email || '',
                phone: editingAccountUser.contact || '',
                password: '',
                role: editingAccountUser.user_role || AVAILABLE_ROLES[0],
                isActive: editingAccountUser.is_active,
            });
            setShowAddEditModal(true);
        } else {
            // Reset form for new user
            setFormData({
                name: '',
                email: '',
                phone: '',
                password: '',
                role: AVAILABLE_ROLES[0],
                isActive: true,
            });
        }
    }, [editingAccountUser, AVAILABLE_ROLES]);

    // Adds a class to the body to prevent scrolling when a modal is open
    useEffect(() => {
        if (showAddEditModal || showBulkUploadModal || showBulkRegistrationSummary || showConfirmDeleteModal) {
            document.body.classList.add('modal-open');
        } else {
            document.body.classList.remove('modal-open');
        }
        return () => {
            document.body.classList.remove('modal-open');
        };
    }, [showAddEditModal, showBulkUploadModal, showBulkRegistrationSummary, showConfirmDeleteModal]);

    // --- Event Handlers & Logic Functions ---

    // Handles changes to form input fields
    const handleChange = useCallback((e) => {
        if (!canEditUsers) {
            toast.error(editPermissionDeniedMessage);
            return;
        }
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    }, [canEditUsers, editPermissionDeniedMessage]);

    // Resets form state and closes the Add/Edit modal
    const resetFormAndCloseModal = useCallback(() => {
        setFormData({
            name: '',
            email: '',
            phone: '',
            password: '',
            role: AVAILABLE_ROLES[0],
            isActive: true,
        });
        setEditingAccountUser(null);
        setShowAddEditModal(false);
        setShowPassword(false);
    }, [AVAILABLE_ROLES]);

    // Handles form submission for adding or updating a user
    const handleSubmitAccountUserForm = async (e) => {
        e.preventDefault();
        setLoading(true);

        if (!canEditUsers) {
            toast.error(editPermissionDeniedMessage);
            setLoading(false);
            return;
        }

        const { name, email, phone, password, role, isActive } = formData;
        const isNewUser = !editingAccountUser;

        if (!name || !email || !phone || !role) {
            toast.error('Please fill all required fields.');
            setLoading(false);
            return;
        }

        if (isNewUser && !password) {
            toast.error('Please provide a password for the new user.');
            setLoading(false);
            return;
        }

        // Correctly handle tenantId for non-super-admin users
        if (!isSuperAdmin && !tenantId) {
            toast.error('Session expired. Please login again.');
            setLoading(false);
            return;
        }

        try {
            const userPayload = {
                user_name: name,
                email: email,
                contact: phone,
                user_role: role,
                is_active: isActive,
                updated_at: getCurrentTimeISOString(),
                updated_by: userId
            };

            if (isNewUser) {
                // Logic for adding a new user
                const existingUsers = await axios.get(`/api/v1/tables/ap_users?email=eq.${email}`);
                if (existingUsers.data?.length > 0) {
                    toast.error("A user with this email already exists. Please use a different email.");
                    setLoading(false);
                    return;
                }
                userPayload.user_password = CryptoJS.SHA256(password).toString();
                userPayload.created_at = getCurrentTimeISOString();
                userPayload.created_by = userId;
                // Add the tenant_id to the payload only for non-super_admin users
                userPayload.tenant_id = isSuperAdmin ? null : tenantId;
                
                await axios.post('/api/v1/tables/ap_users', [userPayload]);
                toast.success('User registered successfully!');

            } else {
                // Logic for editing an existing user
                if (password) {
                    userPayload.user_password = CryptoJS.SHA256(password).toString();
                }
                const patchUrl = `/api/v1/tables/ap_users?id=eq.${editingAccountUser.id}`;
                await axios.patch(patchUrl, userPayload);
                toast.success('User updated successfully!');
            }

            resetFormAndCloseModal();
            fetchAccountUsers();
        } catch (error) {
            console.error('Operation error:', error);
            let errorMessage = error.response?.data?.message || error.message || 'An unexpected error occurred during operation.';
            toast.error(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    const handleEditAccountUser = useCallback((accountUser) => {
        if (!canEditUsers) {
            toast.error(editPermissionDeniedMessage);
            return;
        }
        setEditingAccountUser(accountUser);
    }, [canEditUsers, editPermissionDeniedMessage]);

    const handleDeleteAccountUserClick = useCallback((accountUser) => {
        if (!canDeleteUsers) {
            toast.error(deletePermissionDeniedMessage);
            return;
        }
        setAccountUserToDelete(accountUser);
        setShowConfirmDeleteModal(true);
    }, [canDeleteUsers, deletePermissionDeniedMessage]);

    const confirmDeleteAccountUser = async () => {
        if (!accountUserToDelete) return;
        setLoading(true);

        if (!canDeleteUsers) {
            toast.error(deletePermissionDeniedMessage);
            setLoading(false);
            setShowConfirmDeleteModal(false);
            return;
        }
        
        try {
            await axios.delete(`/api/v1/tables/ap_users?id=eq.${accountUserToDelete.id}`);
            toast.success("User deleted successfully!");
            fetchAccountUsers();
            setShowConfirmDeleteModal(false);
            setAccountUserToDelete(null);
        } catch (error) {
            console.error("Error deleting user:", error);
            let errorMessage = error.response?.data?.message || "Failed to delete user.";
            toast.error(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    const cancelDelete = useCallback(() => {
        setShowConfirmDeleteModal(false);
        setAccountUserToDelete(null);
    }, []);

    // Toggles a user's active/inactive status
    const handleChangeUserStatus = async (user) => {
        if (!canEditUsers) {
            toast.error(editPermissionDeniedMessage);
            return;
        }
        setLoading(true);
        try {
            const newStatus = !user.is_active;
            const updatedUsers = accountUsers.map(u =>
                u.id === user.id ? { ...u, is_active: newStatus } : u
            );
            setAccountUsers(updatedUsers);

            await axios.patch(`/api/v1/tables/ap_users?id=eq.${user.id}`, {
                is_active: newStatus,
                updated_at: getCurrentTimeISOString(),
                updated_by: userId
            });

            toast.success(`User status changed to ${newStatus ? 'Active' : 'Inactive'}!`);
        } catch (error) {
            console.error("Error changing user status:", error);
            const originalStatus = !user.is_active;
            setAccountUsers(accountUsers.map(u =>
                u.id === user.id ? { ...u, is_active: originalStatus } : u
            ));
            toast.error("Failed to update user status.");
        } finally {
            setLoading(false);
        }
    };

    // Downloads a template Excel file for bulk registration
    const handleDownloadTemplate = () => {
        const headers = [['user_name', 'email', 'contact', 'user_role', 'password']];
        const ws = XLSX.utils.aoa_to_sheet(headers);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Users");
        XLSX.writeFile(wb, "user_registration_template.xlsx");
    };

    // Handles the file change event for bulk upload and validates the data
    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (!file) {
            setUploadedUsers([]);
            setValidUsers([]);
            setInvalidUsers([]);
            return;
        }

        setIsProcessingFile(true);
        setBulkUploadErrors(null);
        setUploadedUsers([]);
        setValidUsers([]);
        setInvalidUsers([]);

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = new Uint8Array(event.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

                if (json.length < 2) {
                    setBulkUploadErrors('The Excel file is empty or has no data rows.');
                    setIsProcessingFile(false);
                    return;
                }

                const headers = json[0];
                const requiredHeaders = ['user_name', 'email', 'contact', 'user_role', 'password'];
                const missingHeaders = requiredHeaders.filter(h => !headers.includes(h));

                if (missingHeaders.length > 0) {
                    setBulkUploadErrors(`Missing required columns in the Excel file: ${missingHeaders.join(', ')}. Please use the provided template.`);
                    setIsProcessingFile(false);
                    return;
                }

                const usersData = json.slice(1).map(row => {
                    const user = {};
                    headers.forEach((header, index) => {
                        user[header] = row[index];
                    });
                    return user;
                });

                const existingAccountUserMap = new Map();
                accountUsers.forEach(accountUser => existingAccountUserMap.set(String(accountUser.email).toLowerCase(), accountUser));

                const validatedUsers = usersData.map((user, index) => {
                    const errors = [];

                    if (!user.user_name) errors.push('User name is required.');
                    if (!user.email) errors.push('Email is required.');
                    if (!user.contact) errors.push('Contact is required.');
                    if (!user.user_role) errors.push('User role is required.');
                    const existingAccountUser = existingAccountUserMap.get(String(user.email).toLowerCase());
                    if (!user.password && !existingAccountUser) {
                        errors.push('Password is required for new users.');
                    }

                    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                    if (user.email && !emailRegex.test(user.email)) {
                        errors.push('Invalid email format.');
                    }

                    const phoneRegex = /^\+?[0-9\s-]{7,15}$/;
                    if (user.contact && !phoneRegex.test(user.contact)) {
                        errors.push('Invalid contact number format.');
                    }

                    if (user.user_role && !AVAILABLE_ROLES.includes(String(user.user_role).toLowerCase())) {
                        errors.push(`Invalid role: '${user.user_role}'. Must be one of: ${AVAILABLE_ROLES.join(', ')}.`);
                    }

                    const status = existingAccountUser ? 'update' : (errors.length > 0 ? 'error' : 'new');

                    return {
                        ...user,
                        user_role: user.user_role?.toLowerCase(),
                        errors: errors.length > 0 ? errors : null,
                        originalIndex: index + 2,
                        status: status,
                        id: existingAccountUser?.id,
                    };
                });

                const valid = validatedUsers.filter(u => !u.errors);
                const invalid = validatedUsers.filter(u => u.errors);
                setUploadedUsers(validatedUsers);
                setValidUsers(valid);
                setInvalidUsers(invalid);
                setIsProcessingFile(false);

            } catch (error) {
                console.error('Error reading Excel file:', error);
                setBulkUploadErrors('Failed to read the Excel file. Please ensure it is a valid format.');
                setUploadedUsers([]);
                setValidUsers([]);
                setInvalidUsers([]);
                setIsProcessingFile(false);
            }
        };
        reader.readAsArrayBuffer(file);
    };

    // Handles the bulk registration process for valid users
    const handleBulkRegistration = async () => {
        if (!validUsers.length) {
            setBulkUploadErrors('There are no valid users to register or update.');
            return;
        }

        if (!userId || !token) {
            setBulkUploadErrors('Session expired. Please log in again.');
            return;
        }

        if (!isSuperAdmin && !tenantId) {
            setBulkUploadErrors('Session expired. Please log in again.');
            return;
        }

        setBulkUploadLoading(true);

        try {
            const newUsersToRegister = validUsers.filter(user => user.status === 'new');
            const usersToUpdate = validUsers.filter(user => user.status === 'update');

            const registrationPromises = newUsersToRegister.map(user => {
                const hashedPassword = CryptoJS.SHA256(user.password).toString();
                const userPayload = {
                    email: user.email,
                    contact: user.contact,
                    user_password: hashedPassword,
                    user_role: user.user_role,
                    user_name: user.user_name,
                    is_active: true,
                    created_at: getCurrentTimeISOString(),
                    updated_at: getCurrentTimeISOString(),
                    created_by: userId,
                    updated_by: userId,
                    tenant_id: isSuperAdmin ? null : tenantId,
                };
                return axios.post('/api/v1/tables/ap_users', [userPayload]);
            });

            const updatePromises = usersToUpdate.map(user => {
                const userPayload = {
                    user_name: user.user_name,
                    contact: user.contact,
                    user_role: user.user_role,
                    updated_at: getCurrentTimeISOString(),
                    updated_by: userId
                };
                if (user.password) {
                    userPayload.user_password = CryptoJS.SHA256(user.password).toString();
                }
                const patchUrl = `/api/v1/tables/ap_users?id=eq.${user.id}`;
                return axios.patch(patchUrl, userPayload);
            });

            const registrationResults = await Promise.allSettled(registrationPromises);
            const updateResults = await Promise.allSettled(updatePromises);

            const registeredCount = registrationResults.filter(r => r.status === 'fulfilled').length;
            const updatedCount = updateResults.filter(r => r.status === 'fulfilled').length;
            const registrationErrors = registrationResults.filter(r => r.status === 'rejected').map(r => r.reason.response?.data?.message || r.reason.message);
            const updateErrors = updateResults.filter(r => r.status === 'rejected').map(r => r.reason.response?.data?.message || r.reason.message);

            setBulkRegistrationSummary({
                registeredCount: registeredCount,
                updatedCount: updatedCount,
                skippedList: [],
                errorsList: [...invalidUsers, ...registrationErrors, ...updateErrors],
            });

            setShowBulkUploadModal(false);
            setShowBulkRegistrationSummary(true);
            fetchAccountUsers();

            if (registrationErrors.length > 0 || updateErrors.length > 0) {
                toast.error("Some operations failed during bulk processing. Check the summary for details.");
            } else {
                toast.success('Bulk registration and updates completed successfully!');
            }

        } catch (error) {
            console.error('Bulk operation error:', error);
            let errorMessage = error.response?.data?.message || error.message || 'An unexpected error occurred during bulk operation.';
            setBulkUploadErrors(errorMessage);
            toast.error(errorMessage);
        } finally {
            setBulkUploadLoading(false);
            if (fileInputRef.current) {
                fileInputRef.current.value = null;
            }
        }
    };

    // Resets the bulk upload modal state
    const resetBulkUploadModal = () => {
        setShowBulkUploadModal(false);
        setUploadedUsers([]);
        setValidUsers([]);
        setInvalidUsers([]);
        setBulkUploadErrors(null);
        setIsProcessingFile(false);
        if (fileInputRef.current) {
            fileInputRef.current.value = null;
        }
    }

    // Resets the bulk registration summary modal state
    const resetBulkRegistrationSummaryModal = () => {
        setShowBulkRegistrationSummary(false);
        setBulkRegistrationSummary({
            registeredCount: 0,
            updatedCount: 0,
            skippedList: [],
            errorsList: [],
        });
    }

    // --- Memoized Table Columns ---

    const baseColumns = useMemo(() => [
        { key: 'id', header: 'ID', sortable: true, filterable: true, filterType: 'text' },
        { key: 'user_name', header: 'Name', sortable: true, filterable: true, filterType: 'text' },
        { key: 'contact', header: 'Phone', sortable: true, filterable: true, filterType: 'text' },
        { key: 'email', header: 'Email', sortable: true, filterable: true, filterType: 'text' },
        {
            key: 'user_role',
            header: 'Role',
            sortable: true,
            filterable: true,
            filterType: 'select',
            filterOptions: () => AVAILABLE_ROLES,
            render: (item) => (
                <span className="role-badge"><span>{item.user_role}</span></span>
            )
        },
        {
            key: 'is_active',
            header: 'Status',
            sortable: true,
            render: (item) => (
                <span className={`status-badge ${item.is_active ? 'active' : 'inactive'}`}>
                    {item.is_active ? 'Active' : 'Inactive'}
                </span>
            )
        }
    ], [AVAILABLE_ROLES]);

    const tenantColumn = useMemo(() => ({
        key: 'tenant_name',
        header: 'Tenant Name',
        sortable: true,
        filterable: true,
        render: (item) => item.tenant_name || 'N/A'
    }), []);

    const accountUserTableColumns = useMemo(() => {
        const columns = isSuperAdmin ? [tenantColumn, ...baseColumns] : baseColumns;
        return [...columns,
        {
            key: 'actions',
            header: 'Actions',
            render: (item) => (
                <div className="table-actions">
                    <button
                        className="action-icon-button"
                        onClick={() => handleEditAccountUser(item)}
                        title={!canEditUsers ? editPermissionDeniedMessage : "Edit user"}
                        disabled={!canEditUsers}
                    >
                        <Edit size={16} color="#4f46e5" />
                    </button>
                    <button
                        className="action-icon-button"
                        onClick={() => handleChangeUserStatus(item)}
                        title={!canEditUsers ? editPermissionDeniedMessage : `Set to ${item.is_active ? 'Inactive' : 'Active'}`}
                        disabled={!canEditUsers}
                    >
                        {item.is_active ? (
                            <ShieldCheck size={16} color="#10b981" />
                        ) : (
                            <ShieldOff size={16} color="#ef4444" />
                        )}
                    </button>
                    {/* {canDeleteUsers && (
                        <button
                            className="action-icon-button"
                            onClick={() => handleDeleteAccountUserClick(item)}
                            title={deletePermissionDeniedMessage}
                            disabled={!canDeleteUsers}
                        >
                            <Trash2 size={16} color="#ef4444" />
                        </button>
                    )} */}
                </div>
            )
        }
        ];
    }, [isSuperAdmin, baseColumns, tenantColumn, handleEditAccountUser, handleChangeUserStatus, handleDeleteAccountUserClick, canEditUsers, canDeleteUsers, editPermissionDeniedMessage, deletePermissionDeniedMessage]);

    // --- Component Render ---

    if (!user) {
        return (
            <div className="permission-denied-container">
                <p>Please log in to view this page.</p>
            </div>
        );
    }

    if (loadingAccountUsers) {
        return <div className="loading-message">Loading users...</div>;
    }

    if (errorAccountUsers) {
        return <div className="error-message">Error: {errorAccountUsers}</div>;
    }

    return (
        <div className="tenant-registration-container">

            <div className="tenant-registration-container">
                <div className="tenant-registration-header">
                    <h1 className="masters-header">User Management</h1>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <button
                            className="add-tenant-btn"
                            onClick={() => { setEditingAccountUser(null); setShowAddEditModal(true); }}
                            disabled={!canEditUsers}
                            title={!canEditUsers ? editPermissionDeniedMessage : "Add a new user"}
                        >
                            <Plus size={18} /> Add User
                        </button>
                        <button
                            className="add-tenant-btn"
                            onClick={() => setShowBulkUploadModal(true)}
                            disabled={!canEditUsers}
                            title={!canEditUsers ? editPermissionDeniedMessage : "Bulk register users from an Excel file"}
                        >
                            <Upload size={18} /> Bulk Register
                        </button>
                    </div>
                </div>

                <div className="card table-card">
                    <h2 className="text-xl font-semibold text-gray-800 mb-4">Registered Users</h2>
                    <TableComponent
                        data={accountUsers}
                        columns={accountUserTableColumns}
                        columnFilters={columnFilters}
                        setColumnFilters={setColumnFilters}
                        sortField={sortField}
                        setSortField={setSortField}
                        sortAsc={sortAsc}
                        setSortAsc={setSortAsc}
                        page={page}
                        setPage={setPage}
                        emptyMessage="No users found. Click 'Add User' to add one."
                        pageSize={10}
                    />
                </div>

                {showAddEditModal && (
                    <div className={classNames("modal-backdrop", { "visible": showAddEditModal })} onClick={() => resetFormAndCloseModal()}>
                        <div className="advanced-filter-panel" onClick={(e) => e.stopPropagation()}>
                            <div className="advanced-filter-header">
                                <KeyRound size={24} className="header-icon" />
                                <h3 className="card-title">{editingAccountUser ? 'Edit User Details' : 'Add New User'}</h3>
                                <button className="close-btn" onClick={() => resetFormAndCloseModal()} title="Close form">
                                    <XCircle size={18} />
                                </button>
                            </div>
                            <form onSubmit={handleSubmitAccountUserForm} className="registration-form">
                                <div className="form-fields-grid">
                                    <div className="form-group">
                                        <label htmlFor="name">
                                            <User size={16} /> Full Name
                                        </label>
                                        <input
                                            type="text"
                                            id="name"
                                            name="name"
                                            value={formData.name}
                                            onChange={handleChange}
                                            placeholder="Enter Full Name"
                                            required
                                            disabled={!canEditUsers}
                                            title={!canEditUsers ? editPermissionDeniedMessage : "Enter the user's full name"}
                                        />
                                    </div>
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
                                            disabled={!canEditUsers}
                                            title={!canEditUsers ? editPermissionDeniedMessage : "Enter the user's email address"}
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label htmlFor="phone">
                                            <Phone size={16} /> Contact
                                        </label>
                                        <input
                                            type="tel"
                                            id="phone"
                                            name="phone"
                                            value={formData.phone}
                                            onChange={handleChange}
                                            placeholder="Enter Contact Number"
                                            required
                                            disabled={!canEditUsers}
                                            title={!canEditUsers ? editPermissionDeniedMessage : "Enter the user's contact number"}
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label htmlFor="password">
                                            <Lock size={16} /> Password {editingAccountUser && "(Leave blank to keep current)"}
                                        </label>
                                        <div className="password-input-wrapper">
                                            <input
                                                type={showPassword ? 'text' : 'password'}
                                                id="password"
                                                name="password"
                                                value={formData.password}
                                                onChange={handleChange}
                                                placeholder={editingAccountUser ? "Leave blank to keep current" : "Enter Password"}
                                                required={!editingAccountUser}
                                                disabled={!canEditUsers}
                                                title={!canEditUsers ? editPermissionDeniedMessage : "Enter password (leave blank to keep current when editing)"}
                                            />
                                            <button
                                                type="button"
                                                className="password-toggle-button"
                                                onClick={() => setShowPassword(!showPassword)}
                                                disabled={!canEditUsers}
                                                title={!canEditUsers ? editPermissionDeniedMessage : "Toggle password visibility"}
                                            >
                                                {showPassword ? (
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                                        <path fillRule="evenodd" d="M13.477 14.89A6 6 0 015.11 6.524l8.367 8.368zm1.414-1.414L10 9.172l-3.293 3.293a1 1 0 01-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 010 1.414z" clipRule="evenodd" />
                                                        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM5.111 5.111l2.41 2.41A6 6 0 0113.477 14.89L15 16.293A8 8 0 105.11 5.11z" clipRule="evenodd" />
                                                    </svg>
                                                ) : (
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                                        <path d="M10 12a2 2 0 100-4 2 2 0 000 4z" />
                                                        <path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" />
                                                    </svg>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                    <div className="form-group">
                                        <label htmlFor="role">
                                            <ShieldCheck size={16} /> Role
                                        </label>
                                        <select
                                            id="role"
                                            name="role"
                                            value={formData.role}
                                            onChange={handleChange}
                                            disabled={!canEditUsers}
                                            title={!canEditUsers ? editPermissionDeniedMessage : "Select the user's role"}
                                        >
                                            {AVAILABLE_ROLES.map(role => (
                                                <option key={role} value={role}>{role}</option>
                                            ))}
                                        </select>
                                    </div>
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
                                                disabled={!canEditUsers}
                                            />
                                            <label htmlFor="isActive" className="toggle-label">
                                                {formData.isActive ? 'Active' : 'Inactive'}
                                            </label>
                                        </div>
                                    </div>
                                </div>
                                <button
                                    type="submit"
                                    className="submit-btn"
                                    disabled={loading || !canEditUsers}
                                    title={!canEditUsers ? editPermissionDeniedMessage : (editingAccountUser ? "Save changes to user details" : "Add new user")}
                                >
                                    {loading ? (editingAccountUser ? 'Updating...' : 'Adding...') : (editingAccountUser ? 'Save Changes' : 'Add User')}
                                </button>
                            </form>
                        </div>
                    </div>
                )}

                {showBulkUploadModal && (
                    <div className={classNames("modal-backdrop", { "visible": showBulkUploadModal })} onClick={resetBulkUploadModal}>
                        <div className="advanced-filter-panel" onClick={(e) => e.stopPropagation()}>
                            <div className="advanced-filter-header">
                                <Upload size={24} className="header-icon" />
                                <h3 className="card-title">Bulk User Registration</h3>
                                <button className="close-btn" onClick={resetBulkUploadModal} title="Close form">
                                    <XCircle size={18} />
                                </button>
                            </div>

                            <div className="bulk-upload-actions">
                                <button
                                    type="button"
                                    onClick={handleDownloadTemplate}
                                    className="bulk-upload-btn"
                                    disabled={!canEditUsers}
                                >
                                    <Download size={18} /> Download Template
                                </button>
                                <div className="file-input-group">
                                    <input
                                        type="file"
                                        id="file-upload"
                                        ref={fileInputRef}
                                        onChange={handleFileChange}
                                        accept=".xlsx, .xls"
                                        disabled={!canEditUsers || isProcessingFile}
                                        style={{ display: 'none' }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="bulk-upload-btn primary"
                                        disabled={!canEditUsers || isProcessingFile}
                                    >
                                        <Upload size={18} /> Select Excel File
                                    </button>
                                    {fileInputRef.current?.files[0] && (
                                        <span className="file-name">{fileInputRef.current.files[0].name}</span>
                                    )}
                                </div>
                            </div>

                            {isProcessingFile && (
                                <div className="message-box info">
                                    <Info size={20} />
                                    <p>Processing file, please wait...</p>
                                </div>
                            )}

                            {bulkUploadErrors && (
                                <div className="message-box error">
                                    <AlertTriangle size={20} />
                                    <p>{bulkUploadErrors}</p>
                                </div>
                            )}

                            {uploadedUsers.length > 0 && (
                                <div className="uploaded-data-preview">
                                    {validUsers.length > 0 && (
                                        <div className="data-section">
                                            <h4 className="preview-title success">Users to be registered ({validUsers.length})</h4>
                                            <div className="table-wrapper bordered">
                                                <table className="uploaded-users-table">
                                                    <thead>
                                                        <tr>
                                                            <th className="table-header">Row #</th>
                                                            <th className="table-header">Name</th>
                                                            <th className="table-header">Email</th>
                                                            <th className="table-header">Contact</th>
                                                            <th className="table-header">Role</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {validUsers.map((user, index) => (
                                                            <tr key={index} className="table-row">
                                                                <td className="table-cell">{user.originalIndex}</td>
                                                                <td className="table-cell">{user.user_name}</td>
                                                                <td className="table-cell">{user.email}</td>
                                                                <td className="table-cell">{user.contact}</td>
                                                                <td className="table-cell">{user.user_role}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}

                                    {invalidUsers.length > 0 && (
                                        <div className="data-section mt-4">
                                            <h4 className="preview-title error">Users with errors ({invalidUsers.length})</h4>
                                            <div className="table-wrapper bordered">
                                                <table className="uploaded-users-table">
                                                    <thead>
                                                        <tr>
                                                            <th className="table-header">Row #</th>
                                                            <th className="table-header">Email</th>
                                                            <th className="table-header">Errors</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {invalidUsers.map((user, index) => (
                                                            <tr key={index}>
                                                                <td className="table-cell">{user.originalIndex}</td>
                                                                <td className="table-cell">{user.email}</td>
                                                                <td className="table-cell">
                                                                    <ul className="error-list">
                                                                        {user.errors?.map((err, i) => <li key={i}>{err}</li>)}
                                                                    </ul>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        onClick={handleBulkRegistration}
                                        className="submit-btn"
                                        style={{ marginTop: '20px' }}
                                        disabled={bulkUploadLoading || !canEditUsers || validUsers.length === 0}
                                    >
                                        {bulkUploadLoading ? 'Processing...' : `Process ${validUsers.length} Users`}
                                    </button>
                                </div>
                            )}

                        </div>
                    </div>
                )}

                {showBulkRegistrationSummary && (
                    <div className={classNames("modal-backdrop", { "visible": showBulkRegistrationSummary })} onClick={resetBulkRegistrationSummaryModal}>
                        <div className="advanced-filter-panel" onClick={(e) => e.stopPropagation()}>
                            <div className="advanced-filter-header">
                                <Info size={24} className="header-icon" />
                                <h3 className="card-title">Bulk Registration Summary</h3>
                                <button className="close-btn" onClick={resetBulkRegistrationSummaryModal} title="Close form">
                                    <XCircle size={18} />
                                </button>
                            </div>
                            <div className="summary-section">
                                <p className="summary-item success">Successfully registered: <span className="font-semibold">{bulkRegistrationSummary.registeredCount}</span> users.</p>
                                <p className="summary-item success">Successfully updated: <span className="font-semibold">{bulkRegistrationSummary.updatedCount}</span> users.</p>
                                {bulkRegistrationSummary.skippedList.length > 0 && (
                                    <div className="summary-item warning">
                                        <p>Skipped users ({bulkRegistrationSummary.skippedList.length}):</p>
                                        <div className="table-wrapper bordered">
                                            <table className="uploaded-users-table summary-table">
                                                <thead>
                                                    <tr>
                                                        <th className="table-header">Row #</th>
                                                        <th className="table-header">Email</th>
                                                        <th className="table-header">Reason</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {bulkRegistrationSummary.skippedList.map((user, index) => (
                                                        <tr key={index}>
                                                            <td className="table-cell">{user.originalIndex}</td>
                                                            <td className="table-cell">{user.email}</td>
                                                            <td className="table-cell">{user.reason}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                                {bulkRegistrationSummary.errorsList.length > 0 && (
                                    <div className="summary-item error">
                                        <p>Users with errors ({bulkRegistrationSummary.errorsList.length}):</p>
                                        <div className="table-wrapper bordered">
                                            <table className="uploaded-users-table summary-table">
                                                <thead>
                                                    <tr>
                                                        <th className="table-header">Row #</th>
                                                        <th className="table-header">Email</th>
                                                        <th className="table-header">Errors</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {bulkRegistrationSummary.errorsList.map((user, index) => (
                                                        <tr key={index}>
                                                            <td className="table-cell">{user.originalIndex}</td>
                                                            <td className="table-cell">{user.email}</td>
                                                            <td className="table-cell">
                                                                <ul className="error-list">
                                                                    {user.errors?.map((err, i) => <li key={i}>{err}</li>)}
                                                                </ul>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
                {showConfirmDeleteModal && accountUserToDelete && (
                    <div className={classNames("modal-backdrop", { "visible": showConfirmDeleteModal })} onClick={cancelDelete}>
                        <div className="advanced-filter-panel" onClick={(e) => e.stopPropagation()}>
                            <div className="advanced-filter-header">
                                <AlertTriangle size={20} className="text-yellow-500 mr-3" />
                                <h3>Confirm Deletion</h3>
                            </div>
                            <p className="modal-body" style={{ marginBottom: '20px', color: 'var(--gray-700)' }}>
                                Are you sure you want to delete the user "<span className="font-bold">{accountUserToDelete.user_name}</span>" (ID: {accountUserToDelete.id})?
                                This action cannot be undone.
                            </p>
                            <div className="advanced-filter-actions">
                                <button
                                    className="clear-btn"
                                    onClick={cancelDelete}
                                >
                                    Cancel
                                </button>
                                <button
                                    className="apply-btn"
                                    onClick={confirmDeleteAccountUser}
                                    disabled={loading || !canDeleteUsers}
                                    title={!canDeleteUsers ? deletePermissionDeniedMessage : "Confirm deletion of user"}
                                >
                                    {loading ? 'Deleting...' : 'Delete'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
                <ToastContainer />
            </div>
        </div>
    );
};

export default UserTable;
