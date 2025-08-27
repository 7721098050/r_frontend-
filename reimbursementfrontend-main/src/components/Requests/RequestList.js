// src/pages/RequestList.js
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Filter, Search, Download, Edit, Trash2, Eye, X, ChevronDown, Calendar, FileText, User, Hash, Clock, ListFilter, DollarSign, Loader2, Info } from 'lucide-react';
import { useSelector } from 'react-redux';
import ViewDocumentModal from '../View/ViewDocumentModal'; // Assuming this path is correct
import TableComponent from '../common/TableComponent'; // Assuming this path is correct
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { canUserView, canUserEdit, canUserDelete } from '../../permissions'; // Assuming this path is correct
import { encryptId } from '../../utils/cryptoUtils'; // Assuming this path is correct
import axios from 'axios'; // Import axios for API calls
import '../styles/ExtractionQueue.css'; // Use the same styling as ExtractionQueue

const API_BASE_URL = ''; // The base URL for your API endpoints. Can be an empty string if using relative paths.
const REIMBURSEMENT_API_URL = '/api/v1/tables/reimb_requests';
const PAGE_SIZE = 10;

/**
 * Renders the list of reimbursement requests with filtering, sorting, and actions.
 * It is designed to mimic the look and feel of the ExtractionQueue page.
 */
const RequestList = () => {
    const navigate = useNavigate();
    // Get user and token from Redux store, similar to ExtractionQueue.js
    const user = useSelector(state => state.auth.user);
    const token = user?.token;
    const userRole = user?.role;

    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
    const [sortField, setSortField] = useState('created_at');
    const [sortAsc, setSortAsc] = useState(false);
    const [page, setPage] = useState(1);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedFileForModal, setSelectedFileForModal] = useState(null);
    const [showConfirmDeleteModal, setShowConfirmDeleteModal] = useState(false);
    const [requestToDelete, setRequestToDelete] = useState(null);

    // Permissions based on user role
    const canViewReimbursementList = canUserView(userRole, '/requests');
    const canEditRequest = canUserEdit(userRole, 'reimbursement_request_edit');
    const canDeleteRequest = canUserDelete(userRole, 'reimbursement_request_delete');
    const editPermissionDeniedMessage = 'You do not have permission to edit this request.';
    const deletePermissionDeniedMessage = 'You do not have permission to delete this request.';

    const [columnFilters, setColumnFilters] = useState({
        id: '',
        requester: '',
        approver: '',
        date: '',
        totalAmount: '',
        status: '',
    });

    const [filters, setFilters] = useState({
        from_date: '',
        to_date: '',
    });

    /**
     * Capitalizes the first letter of each word and replaces underscores with spaces.
     * @param {string} str The string to capitalize.
     * @returns {string} The capitalized string.
     */
    const capitalize = useCallback((str) => {
        if (!str) return '';
        return String(str)
            .replace(/_/g, ' ')
            .split(' ')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    }, []);

    /**
     * Returns a color for a given status.
     * @param {string} status The status string.
     * @returns {string} The hex color code.
     */
    const statusColor = useCallback((status) => {
        const map = {
            draft: '#94a3b8',
            waiting_for_approval: '#f59e0b',
            stage_1_approved: '#10b981',
            stage_2_approved: '#10b981',
            stage_1_rejected: '#ef4444',
            stage_2_rejected: '#ef4444',
            processed: '#16a34a',
            cancelled: '#6b7280',
            default: '#9ca3af',
        };
        return map[status.toLowerCase()] || map.default;
    }, []);

    /**
     * Renders a series of dots to represent the stage of a request, as seen in ExtractionQueue.js.
     * @param {string} currentStage The current stage of the request.
     * @returns {JSX.Element} The status tracker component.
     */
    const getStatusDots = useCallback((currentStage) => {
        // Stages for a reimbursement request workflow
        const stages = ['Submitted', 'Approved', 'Processed'];
        const currentStageIndex = stages.indexOf(currentStage);

        return (
            <div className="status-tracker">
                {stages.map((stage, index) => {
                    const isCompleted = index <= currentStageIndex;
                    let dotColor = '#d1d5db';
                    let lineColor = '#d1d5db';

                    if (isCompleted) {
                        dotColor = '#27ae60';
                        lineColor = '#27ae60';
                    }

                    return (
                        <div key={stage} className="tracker-step">
                            <div className="tooltip-wrapper">
                                <div
                                    className="dot"
                                    style={{ backgroundColor: dotColor, borderColor: dotColor }}
                                >
                                </div>
                                <span className="tooltip-text">{stage}</span>
                            </div>
                            {index !== stages.length - 1 && (
                                <div
                                    className="line"
                                    style={{ backgroundColor: lineColor }}
                                />
                            )}
                        </div>
                    );
                })}
            </div>
        );
    }, []);


    /**
     * Fetches reimbursement requests from the API.
     */
    const fetchRequests = useCallback(async () => {
        if (!canViewReimbursementList || !user || !token) {
            console.warn("User does not have permission, is not logged in, or token is missing.");
            setLoading(false);
            return;
        }

        setLoading(true);
        try {
            const config = {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            };

            const response = await axios.get(`${API_BASE_URL}${REIMBURSEMENT_API_URL}`, config);
            if (response.status === 200) {
                const data = response.data;
                const processedData = data.map(req => {
                    const totalAmount = req.lineItems ? req.lineItems.reduce((sum, item) => sum + parseFloat(item.amount || 0), 0) : 0;
                    const requesterName = req.requesterName || `User ${req.requesterId}`;
                    const attachedBills = req.attachedBills ? req.attachedBills.map(bill => ({
                        ...bill,
                        url: bill.url.startsWith('http') ? bill.url : `${API_BASE_URL}${bill.url}`
                    })) : [];

                    return {
                        ...req,
                        date: req.requestDate,
                        totalAmount: totalAmount,
                        requester: requesterName,
                        attachedBills: attachedBills,
                        stage: req.stage || 'Submitted', // Default stage if not present
                        status: req.status || 'Draft', // Default status if not present
                    };
                });
                setRequests(processedData);
                toast.success('Reimbursement requests loaded successfully!');
            } else {
                const errorText = response.data?.message || 'Failed to fetch requests.';
                toast.error(`Failed to fetch requests: ${errorText}`);
            }
        } catch (err) {
            console.error('Error fetching requests:', err);
            toast.error('Error connecting to the server. Please check your network.');
        } finally {
            setLoading(false);
        }
    }, [canViewReimbursementList, user, token]);

    useEffect(() => {
        fetchRequests();
    }, [fetchRequests]);

    const handleEditRequest = useCallback((requestId) => {
        if (!canEditRequest) {
            toast.error(editPermissionDeniedMessage);
            return;
        }
        // Navigate to the new-request page with the encrypted ID
        navigate(`/new-request?id=${encryptId(requestId)}`);
    }, [canEditRequest, navigate, editPermissionDeniedMessage]);

    const handleDeleteRequest = useCallback((requestId) => {
        if (!canDeleteRequest) {
            toast.error(deletePermissionDeniedMessage);
            return;
        }
        setRequestToDelete(requestId);
        setShowConfirmDeleteModal(true);
    }, [canDeleteRequest, deletePermissionDeniedMessage]);

    const confirmDeleteRequest = useCallback(async () => {
        if (!requestToDelete) return;
        if (!canDeleteRequest) {
            toast.error(deletePermissionDeniedMessage);
            setShowConfirmDeleteModal(false);
            return;
        }

        try {
            const response = await axios.delete(`${API_BASE_URL}/${REIMBURSEMENT_API_URL}/${requestToDelete}`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (response.status === 200) {
                setRequests(prevRequests => prevRequests.filter(req => req.id !== requestToDelete));
                toast.success('Reimbursement request deleted successfully!');
            } else {
                const errorText = response.data?.message || 'Failed to delete request.';
                toast.error(`Failed to delete request: ${errorText}`);
            }
        } catch (error) {
            console.error('Error deleting request:', error);
            toast.error('Error deleting request. Please check your network.');
        } finally {
            setShowConfirmDeleteModal(false);
            setRequestToDelete(null);
        }
    }, [requestToDelete, canDeleteRequest, token, deletePermissionDeniedMessage]);

    const cancelDelete = useCallback(() => {
        setShowConfirmDeleteModal(false);
        setRequestToDelete(null);
    }, []);

    const openDocumentViewModal = useCallback((file) => {
        setSelectedFileForModal(file);
        setIsModalOpen(true);
    }, []);

    const closeDocumentViewModal = useCallback(() => {
        setIsModalOpen(false);
        setSelectedFileForModal(null);
    }, []);

    const filteredRequests = useMemo(() => {
        let result = [...requests];
        // Apply advanced filters
        if (filters.from_date) {
            result = result.filter(req => req.date && new Date(req.date) >= new Date(filters.from_date));
        }
        if (filters.to_date) {
            result = result.filter(req => req.date && new Date(req.date) <= new Date(filters.to_date));
        }

        // Apply column filters
        const combinedFilters = { ...columnFilters };
        if (combinedFilters.id) {
            result = result.filter(req => req.id?.toLowerCase().includes(combinedFilters.id.toLowerCase()));
        }
        if (combinedFilters.requester) {
            result = result.filter(req => req.requester?.toLowerCase().includes(combinedFilters.requester.toLowerCase()));
        }
        if (combinedFilters.approver) {
            result = result.filter(req => req.approver?.toLowerCase().includes(combinedFilters.approver.toLowerCase()));
        }
        if (combinedFilters.totalAmount) {
            result = result.filter(req => req.totalAmount?.toString().toLowerCase().includes(combinedFilters.totalAmount.toLowerCase()));
        }
        if (combinedFilters.status) {
            result = result.filter(req => req.status?.toLowerCase() === combinedFilters.status.toLowerCase());
        }

        return result;
    }, [requests, filters, columnFilters]);

    useEffect(() => {
        setPage(1);
    }, [filteredRequests]);

    const clearAllFilters = useCallback(() => {
        setFilters({ from_date: '', to_date: '' });
        setColumnFilters({
            id: '',
            requester: '',
            approver: '',
            date: '',
            totalAmount: '',
            status: '',
        });
        toast.info('All filters cleared.');
    }, []);

    const hasActiveFilters = useMemo(() => {
        return Object.values(filters).some(v => v) || Object.values(columnFilters).some(v => v);
    }, [filters, columnFilters]);

    const getUniqueValues = useCallback((field) => {
        const uniqueValues = [...new Set(requests.map(req => req[field]))].filter(Boolean);
        return uniqueValues.map(value => ({ value, label: capitalize(value) }));
    }, [requests, capitalize]);

    const columns = useMemo(() => {
        let baseColumns = [
            {
                key: 'id',
                header: <><Hash size={14} /> ID</>,
                sortable: true,
                filterable: true,
                render: (item) => item.request_id,
            },
            {
                key: 'date',
                header: <><Calendar size={14} /> Request Date</>,
                sortable: true,
                filterable: true,
                filterType: 'date',
                render: (item) => (item.request_date ? new Date(item.request_date).toLocaleDateString('en-GB') : '—'),
            },
            
            {
                key: 'totalAmount',
                header: <><DollarSign size={14} /> Total Amount</>,
                sortable: true,
                filterable: true,
                render: (item) => `₹${item.totalAmount ? item.totalAmount.toFixed(2) : '0.00'}`,
            },
            {
                key: 'stage',
                header: 'Stage',
                sortable: true,
                filterable: true,
                filterType: 'select',
                filterOptions: () => getUniqueValues('stage'),
                render: (item) => getStatusDots(item.stage),
            },
            {
                key: 'status',
                header: <><ListFilter size={14} /> Status</>,
                sortable: true,
                filterable: true,
                filterType: 'select',
                filterOptions: () => getUniqueValues('status'),
                render: (item) => (
                    <span
                        className="status-badge"
                        style={{
                            backgroundColor: statusColor(item.status) + '20',
                            color: statusColor(item.status),
                            border: `1px solid ${statusColor(item.status)}40`,
                        }}
                    >
                        {capitalize(item.status)}
                    </span>
                ),
            },
            {
                key: 'actions',
                header: <div>Actions</div>,
                sortable: false,
                filterable: false,
                render: (item) => (
                    <div className="action-btn-group">
                        {/* View button - for viewing the first attached bill */}
                        {item.attachedBills.length > 0 && (
                            <button
                                className="action-btn"
                                onClick={(e) => { e.stopPropagation(); openDocumentViewModal(item.attachedBills[0]); }}
                                title="View Document"
                            >
                                <Eye size={16} />
                            </button>
                        )}
                        {/* Edit button - navigates to the new-request page */}
                        <button
                            className="action-btn"
                            onClick={(e) => { e.stopPropagation(); handleEditRequest(item.id); }}
                            title={canEditRequest ? "Edit Request" : editPermissionDeniedMessage}
                            disabled={!canEditRequest}
                        >
                            <Edit size={16} />
                        </button>
                        {/* Delete button */}
                        <button
                            className="action-btn delete-btn"
                            onClick={(e) => { e.stopPropagation(); handleDeleteRequest(item.id); }}
                            title={canDeleteRequest ? "Delete Request" : deletePermissionDeniedMessage}
                            disabled={!canDeleteRequest}
                        >
                            <Trash2 size={16} />
                        </button>
                    </div>
                ),
            },
        ];
        return baseColumns;
    }, [handleEditRequest, handleDeleteRequest, openDocumentViewModal, getUniqueValues, getStatusDots, statusColor, capitalize, canEditRequest, canDeleteRequest, editPermissionDeniedMessage, deletePermissionDeniedMessage]);

    if (!canViewReimbursementList) {
        return (
            <div className="processing-queue">
                <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} newestOnTop={false} closeOnClick rtl={false} pauseOnFocusLoss draggable pauseOnHover />
                <div className="queue-header">
                    <h2 className="queue-title">Access Denied</h2>
                </div>
                <div className="empty-state">
                    <p>You do not have permission to view this page. Please contact your administrator.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="processing-queue">
            <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} newestOnTop={false} closeOnClick rtl={false} pauseOnFocusLoss draggable pauseOnHover />
            <div className="queue-header">
                <h2 className="queue-title">Reimbursement Requests ({filteredRequests.length} items)</h2>
                <button
                    className="filter-toggle-btn"
                    onClick={() => setShowAdvancedFilter(!showAdvancedFilter)}
                >
                    <Filter size={18} />
                    Advanced Filter
                    <ChevronDown
                        size={16}
                        style={{
                            transform: showAdvancedFilter ? 'rotate(180deg)' : 'rotate(0deg)',
                            transition: 'transform 0.2s ease'
                        }}
                    />
                </button>
            </div>
            {/* <div className="section-separator"></div> */}
        
            {showAdvancedFilter && (
                <div className="modal-overlay">
                    <div className="advanced-filter-panel">
                        <div className="advanced-filter-header">
                            <h3>
                                <ListFilter size={20} /> Advanced Filters
                            </h3>
                            <button
                                className="close-btn"
                                onClick={() => setShowAdvancedFilter(false)}
                                aria-label="Close advanced filters"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="advanced-filters-grid">
                            <div className="filter-group">
                                <label><Calendar size={14} /> From Date</label>
                                <input
                                    type="date"
                                    value={filters.from_date}
                                    onChange={(e) =>
                                        setFilters((prev) => ({
                                            ...prev,
                                            from_date: e.target.value,
                                        }))
                                    }
                                />
                            </div>

                            <div className="filter-group">
                                <label><Calendar size={14} /> To Date</label>
                                <input
                                    type="date"
                                    value={filters.to_date}
                                    onChange={(e) =>
                                        setFilters((prev) => ({ ...prev, to_date: e.target.value }))
                                    }
                                />
                            </div>
                        </div>

                        <div className="advanced-filter-actions">
                            <button className="clear-btn" onClick={clearAllFilters}>
                                Clear All Filters
                            </button>
                            <button
                                className="apply-btn"
                                onClick={() => setShowAdvancedFilter(false)}
                            >
                                Apply Filters
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {hasActiveFilters && (
                <div className="active-filters">
                    <span className="active-filters-label">Active Filters:</span>
                    <div className="filter-tags">
                        {Object.entries({ ...filters, ...columnFilters }).map(
                            ([key, value]) => {
                                if (!value) return null;

                                let displayKey = key.replace(/_/g, ' ');
                                let displayValue = value;
                                
                                if (key === 'from_date' || key === 'to_date' || key === 'date') {
                                    displayKey = `Date`;
                                }

                                if (key === 'status') {
                                    displayValue = capitalize(value);
                                }

                                return (
                                    <span key={key} className="filter-tag">
                                        {capitalize(displayKey)}: {displayValue}
                                        <button
                                            onClick={() => {
                                                if (key in filters) {
                                                    setFilters((prev) => ({ ...prev, [key]: '' }));
                                                } else {
                                                    setColumnFilters((prev) => ({ ...prev, [key]: '' }));
                                                }
                                            }}
                                        >
                                            <X size={12} />
                                        </button>
                                    </span>
                                );
                            }
                        )}
                        <button className="clear-all-tag" onClick={clearAllFilters}>
                            Clear All <X size={14} />
                        </button>
                    </div>
                </div>
            )}
            
            {loading ? (
                <div className="empty-state">
                    <Loader2 size={40} className="animate-spin text-gray-400" />
                    <p>Loading requests...</p>
                </div>
            ) : (
                <TableComponent
                    data={filteredRequests}
                    columns={columns}
                    columnFilters={columnFilters}
                    setColumnFilters={setColumnFilters}
                    sortField={sortField}
                    setSortField={setSortField}
                    sortAsc={sortAsc}
                    setSortAsc={setSortAsc}
                    page={page}
                    setPage={setPage}
                    emptyMessage="No reimbursement requests found matching your criteria."
                />
            )}

            {showConfirmDeleteModal && requestToDelete && (
                <div className="modal-overlay">
                    <div className="advanced-filter-panel">
                        <div className="advanced-filter-header">
                            <Info size={20} className="text-yellow-500 mr-3" />
                            <h3>Confirm Deletion</h3>
                        </div>
                        <p className="modal-body" style={{ marginBottom: '20px', color: 'var(--gray-700)' }}>
                            Are you sure you want to delete this request with ID: <span className="font-bold">{requestToDelete}</span>?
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
                                onClick={confirmDeleteRequest}
                            >
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ViewDocumentModal
                isOpen={isModalOpen}
                onRequestClose={closeDocumentViewModal}
                fileUrl={selectedFileForModal?.url}
                fileName={selectedFileForModal?.name}
                mimeType={selectedFileForModal?.mimeType}
            />
        </div>
    );
};

export default RequestList;