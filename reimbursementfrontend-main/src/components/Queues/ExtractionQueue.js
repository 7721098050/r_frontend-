import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ViewDocumentModal from '../View/ViewDocumentModal';
import {
    Search, Filter, X, ChevronDown, Calendar, FileText,
    User, Hash, Clock, ListFilter, DollarSign,
    Trash2, // Import Trash2 icon for delete
    Info, // Import Info icon
    Lock,
    Loader2
} from 'lucide-react';
import { useSelector } from 'react-redux'; // Import useSelector
import '../styles/ExtractionQueue.css';
import '../styles/AdvancedFilter.css';
import TableComponent from '../common/TableComponent';
import { canUserView, canUserDelete } from '../../permissions'; // Import permission helpers
import { toast, ToastContainer } from 'react-toastify'; // Import toast and ToastContainer
import { encryptId } from '../../utils/cryptoUtils'; // Import crypto utils
import axios from 'axios'; // Import axios for API calls

const PAGE_SIZE = 10;

const ExtractionQueue = () => {
    const [files, setFiles] = useState([]);
    const [page, setPage] = useState(1);
    const [sortField, setSortField] = useState('created_at');
    const [sortAsc, setSortAsc] = useState(false);
    const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
    const [loading, setLoading] = useState(true);
    const [userRole, setUserRole] = useState(null);
    const [showConfirmDeleteModal, setShowConfirmDeleteModal] = useState(false);
    const [invoiceToDelete, setInvoiceToDelete] = useState(null);

    // Get user from Redux store
    const user = useSelector(state => state.auth.user);
    const token = user?.token;

    useEffect(() => {
        if (user) {
            setUserRole(user.role);
        }
    }, [user]);

    const canViewInvoiceList = canUserView(userRole, '/invoice_queue');
    const canDeleteInvoice = canUserDelete(userRole, 'invoice_list_delete');

    const deletePermissionDeniedMessage = "You do not have permission to delete invoices.";


    const [columnFilters, setColumnFilters] = useState({
        id: '',
        invoice_number: '',
        vendor: '',
        created_at: '',
        status: '',
        po_number: '',
        invoice_date: '',
        total_amount: '',
    });

    const [filters, setFilters] = useState({
        from_date: '',
        to_date: '',
        vendor: '',
        status: '',
        amount_min: '',
        amount_max: '',
        po_number: '',
    });

    const navigate = useNavigate();

    /**
     * Extracts the base file name from a path and removes common UUID patterns.
     * This function handles UUIDs preceded by either a hyphen (-) or an underscore (_).
     * @param {string} filePath - The full file path.
     * @returns {string} The cleaned file name with extension.
     */
    const formatFileName = useCallback((filePath) => {
        if (!filePath) return 'N/A';
        // Get the base file name (e.g., "some_file_uuid.pdf" from "/path/to/some_file_uuid.pdf")
        const fileNameWithExtension = filePath.split('/').pop();
        if (!fileNameWithExtension) return 'N/A';

        // Regex to match common UUID patterns preceded by an underscore or hyphen,
        // followed by an optional extension.
        // Captures the prefix character (underscore or hyphen), the UUID, and the extension separately.
        const uuidRegex = /(_|-)([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(\.[a-zA-Z0-9]+)?$/;

        const match = fileNameWithExtension.match(uuidRegex);

        if (match) {
            // The part of the filename before the UUID (e.g., "2" in "2_uuid.png")
            const prefixPart = fileNameWithExtension.substring(0, match.index);
            // The file extension (e.g., ".png")
            const extension = match[3] || '';
            return `${prefixPart}${extension}`;
        }
        return fileNameWithExtension;
    }, []);

    useEffect(() => {
        const fetchInvoices = async () => {
            if (!canViewInvoiceList || !user || !token) {
                console.warn("User does not have permission, is not logged in, or token is missing to view Invoice List.");
                setLoading(false);
                return;
            }

            setLoading(true);

            let invoicesUrl = `/api/v1/tables/ap_invoices`;
            let docsUrl = `/api/v1/tables/ap_documents`;

            const config = {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            };

            if (user.role === 'account_user' || user.role === 'account_manager' || user.role === 'tenant_admin') {
                if (!user.user_id || !user.tenantId) {
                    console.error('❌ Missing account_user user_id or tenantId.');
                    setLoading(false);
                    return;
                }
                invoicesUrl += `?tenant_id=eq.${user.tenantId}`;
                docsUrl += `?tenant_id=eq.${user.tenantId}`;
            } else if (user.role === 'account_manager' || user.role === 'tenant_admin') {
                if (!user.tenantId) {
                    console.error('❌ Missing tenantId.');
                    setLoading(false);
                    return;
                }
                invoicesUrl += `?tenant_id=eq.${user.tenantId}`;
                docsUrl += `?tenant_id=eq.${user.tenantId}`;
            } else if (user.role === 'super_admin') {
                // No filters needed for super admin
            }

            try {
                const invoicesResponse = await axios.get(invoicesUrl, config);
                const allInvoicesData = invoicesResponse.data;

                // Filter invoices to only show 'pending' status, making the comparison case-insensitive
                const invoicesData = allInvoicesData.filter(inv => inv.status.toLowerCase() === 'pending');

                const docIds = invoicesData.map(inv => inv.doc_id).filter(Boolean);
                // console.log("Doc IDs : ", docIds);

                let documentsData = [];
                if (docIds.length > 0) {
                    // Fetch each doc separately
                    const docsPromises = docIds.map(docId =>
                        axios.get(
                            docsUrl + (docsUrl.includes('?') ? `&doc_id=eq.${docId}` : `?doc_id=eq.${docId}`),
                            config
                        )
                    );

                    const docsResponses = await Promise.all(docsPromises);

                    documentsData = docsResponses.flatMap(res => res.data);
                }

                // console.log("Doc Data : ", documentsData);

                const documentsMap = new Map(documentsData.map(doc => [doc.doc_id, doc]));

                // console.log("Doc Map : ", documentsMap);


                const formatted = invoicesData.map((inv) => {
                    const ocrData = inv.extracted_data || {};
                    const vendorName =
                        inv.vendor_name ||
                        ocrData.vendor ||
                        ocrData.Name ||
                        ocrData.businessName ||
                        'Unknown';
                    const invoiceNumber =
                        inv.invoice_no || ocrData.invoiceNumber || ocrData.invoiceId || '—';
                    const totalAmount = parseFloat(
                        ocrData.grandTotal ||
                        ocrData.Grand_Total ||
                        ocrData.amount ||
                        ocrData.Amount ||
                        0
                    );
                    const poNumber =
                        inv.po_no || ocrData.poNumber || ocrData.Order_No || '—';
                    const invoiceDate =
                        inv.invoice_date ||
                        ocrData.date ||
                        ocrData.invoiceDate ||
                        ocrData.Invoice_Date ||
                        '';
                    const createdAt = inv.created_at || '';

                    const documentInfo = documentsMap.get(inv.doc_id);
                    const filePath = documentInfo ? documentInfo.file_path : '';

                    // console.log("File Path : ", filePath);

                    return {
                        id: inv.invoice_id,
                        invoice_number: invoiceNumber,
                        vendor: vendorName,
                        total_amount: totalAmount,
                        po_number: poNumber,
                        invoice_date: invoiceDate,
                        file_path: filePath,
                        file_name: formatFileName(filePath),
                        created_at: createdAt,
                        status: inv.status || 'unknown',
                        stage: inv.stage || 'New',
                    };
                });

                setFiles(formatted);
            } catch (err) {
                console.error('❌ Failed to fetch invoices/documents:', err);
                // toast.error('Failed to load invoices/documents.');
            } finally {
                setLoading(false);
            }
        };

        fetchInvoices();
    }, [user, canViewInvoiceList, formatFileName, token]);

    const advancedFilteredFiles = useMemo(() => {
        let result = [...files];

        const combinedFilters = {
            ...filters,
            ...columnFilters,
        };

        // Apply text and select filters (vendor, status, po_number, file_name, invoice_no)
        if (combinedFilters.vendor) {
            result = result.filter(f => f.vendor.toLowerCase().includes(combinedFilters.vendor.toLowerCase()));
        }
        if (combinedFilters.status) {
            result = result.filter(f => f.status.toLowerCase() === combinedFilters.status.toLowerCase());
        }
        if (combinedFilters.po_number) {
            result = result.filter(f => f.po_number?.toLowerCase().includes(combinedFilters.po_number.toLowerCase()));
        }
        if (combinedFilters.invoice_number) {
            result = result.filter(f => String(f.invoice_number)?.toLowerCase().includes(String(combinedFilters.invoice_number).toLowerCase()));
        }
        if (combinedFilters.file_name) {
             result = result.filter(f => f.file_name?.toLowerCase().includes(combinedFilters.file_name.toLowerCase()));
        }
        
        // Apply date filters (from_date, to_date, created_at, invoice_date)
        if (combinedFilters.from_date) {
            result = result.filter(f => f.invoice_date && new Date(f.invoice_date) >= new Date(combinedFilters.from_date));
        }
        if (combinedFilters.to_date) {
            result = result.filter(f => f.invoice_date && new Date(f.invoice_date) <= new Date(combinedFilters.to_date));
        }
        if (combinedFilters.created_at) {
            result = result.filter(f => f.created_at && new Date(f.created_at).toLocaleDateString() === new Date(combinedFilters.created_at).toLocaleDateString());
        }
        if (combinedFilters.invoice_date) {
            result = result.filter(f => f.invoice_date && new Date(f.invoice_date).toLocaleDateString() === new Date(combinedFilters.invoice_date).toLocaleDateString());
        }

        // Apply amount filters (amount_min, amount_max, total_amount)
        if (combinedFilters.amount_min) {
            result = result.filter(f => f.total_amount >= parseFloat(combinedFilters.amount_min));
        }
        if (combinedFilters.amount_max) {
            result = result.filter(f => f.total_amount <= parseFloat(combinedFilters.amount_max));
        }
        if (combinedFilters.total_amount) {
            result = result.filter(f => f.total_amount === parseFloat(combinedFilters.total_amount));
        }

        return result;
    }, [files, filters, columnFilters]);

    useEffect(() => {
        setPage(1);
    }, [advancedFilteredFiles]);

    const clearAllFilters = () => {
        setFilters({
            from_date: '',
            to_date: '',
            vendor: '',
            status: '',
            amount_min: '',
            amount_max: '',
            po_number: '',
        });
        setColumnFilters({
            id: '',
            invoice_number: '',
            vendor: '',
            created_at: '',
            status: '',
            po_number: '',
            invoice_date: '',
            total_amount: '',
        });
    };

    const hasActiveFilters =
        Object.values(filters).some((v) => v) ||
        Object.values(columnFilters).some((v) => v);

    const getUniqueValues = useCallback((field) => {
        return [
            ...new Set(
                files
                    .map((f) => f[field])
                    .filter((val) => val !== null && val !== undefined && val !== '')
            ),
        ];
    }, [files]);

    const statusColor = (status) => {
        const map = {
            uploaded: '#6366f1',
            ocr_done: '#16a34a',
            reconciled: '#f59e0b',
            verified: '#10b981',
            draft_saved: '#94a3b8',
            pending: '#60a5fa', // Blue color for pending status
            default: '#9ca3af',
        };
        return map[status] || map.default;
    };

    const getStatusDots = useCallback((currentStage) => {
        const stages = ['New', 'Review', 'Reconcile', 'Upload'];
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

    const capitalizeStatus = (status) => {
        if (!status) return '';
        return String(status)
            .replace(/_/g, ' ')
            .split(' ')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    };

    const handleDeleteInvoice = useCallback(async (invoiceId) => {
        if (!canDeleteInvoice) {
            toast.error("You do not have permission to delete invoices.");
            return;
        }
        setInvoiceToDelete(invoiceId);
        setShowConfirmDeleteModal(true);
    }, [canDeleteInvoice]);

    const confirmDeleteInvoice = useCallback(async () => {
        if (!invoiceToDelete) return;

        if (!canDeleteInvoice) {
            toast.error("You do not have permission to delete invoices.");
            setShowConfirmDeleteModal(false);
            return;
        }

        if (!user.tenantId || !user.token) {
            toast.error('Authentication information is missing. Please log in again.');
            setShowConfirmDeleteModal(false);
            return;
        }

        try {
            const deleteDocResponse = await axios.delete(`/api/v1/tables/ap_documents?doc_id=eq.${invoiceToDelete}`, {
                headers: {
                    Authorization: `Bearer ${user.token}`,
                },
            });

            if (deleteDocResponse.status !== 200) {
                throw new Error(deleteDocResponse.data.message || 'Failed to delete document entry.');
            }

            const deleteInvoiceResponse = await axios.delete(`/api/v1/tables/ap_invoices?doc_id=eq.${invoiceToDelete}`, {
                headers: {
                    Authorization: `Bearer ${user.token}`,
                },
            });

            if (deleteInvoiceResponse.status !== 200) {
                throw new Error(deleteInvoiceResponse.data.message || 'Failed to delete invoice entry.');
            }


            setFiles(prevFiles => prevFiles.filter(file => file.id !== invoiceToDelete));
            toast.success('Invoice deleted successfully!');
        } catch (error) {
            console.error('Error deleting invoice:', error);
            toast.error(error.message || 'Error deleting invoice.');
        } finally {
            setShowConfirmDeleteModal(false);
            setInvoiceToDelete(null);
        }
    }, [invoiceToDelete, canDeleteInvoice, user]);

    const cancelDelete = useCallback(() => {
        setShowConfirmDeleteModal(false);
        setInvoiceToDelete(null);
    }, []);

    const columns = useMemo(() => {
        let baseColumns = [
            {
                key: 'id',
                header: <><Hash size={14} />ID</>,
                sortable: true,
                filterable: true,
                width: '120px',
                render: (item) => item.id,
            },
            {
                key: 'invoice_number',
                header: <><Hash size={14} />Inv No</>,
                sortable: true,
                filterable: true,
                width: '120px',
                render: (item) => item.invoice_number,
            },
            {
                key: 'po_number',
                header: <><Hash size={14} /> PO No.</>,
                sortable: true,
                filterable: true,
                width: '120px',
            }, 
            {
                key: 'vendor',
                header: <><User size={14} /> Vendor</>,
                sortable: true,
                filterable: true,
                width: '120px',
            },
            {
                key: 'invoice_date',
                header: <><Calendar size={14} /> Inv Date</>,
                sortable: true,
                filterable: true,
                filterType: 'date',
                render: (item) => (item.invoice_date ? new Date(item.invoice_date).toLocaleDateString('en-GB') : '—'),
            },
            {
                key: 'stage',
                header: <div>Stage</div>,
                sortable: true,
                filterable: true,
                filterType: 'select',
                filterOptions: () => getUniqueValues('stage'),
                width: '200px',
                render: (item) => getStatusDots(item.stage),
            },
            {
                key: 'status',
                header: <><span className="status-dot-label"></span> Status</>,
                sortable: true,
                filterable: true,
                filterType: 'select',
                filterOptions: () => getUniqueValues('status'),
                width: '120px',
                render: (item) => (
                    <span
                        className="status-badge"
                        style={{
                            backgroundColor: statusColor(item.status) + '20',
                            color: statusColor(item.status),
                            border: `1px solid ${statusColor(item.status)}40`,
                        }}
                    >
                        {item.status}
                    </span>
                ),
            },
            {
                key: 'file_name',
                header: <><FileText size={14} /> File Name</>,
                sortable: true,
                filterable: true,
                width: '150px',
                render: (item) => item.file_name,
            },
            {
                key: 'created_at',
                header: <><Clock size={14} /> Created On</>,
                sortable: true,
                filterable: true,
                filterType: 'date',
                width: '150px',
                render: (item) =>
                    item.created_at ? (
                        <>
                            {new Date(item.created_at).toLocaleDateString('en-GB')}
                            <br />
                            {new Date(item.created_at).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                            })}
                        </>
                    ) : (
                        '—'
                    ),
            },
        ];

        const canViewInvoiceDetails = user?.role && canUserView(user.role, '/editor/:invoiceId');

        if (canViewInvoiceDetails || canDeleteInvoice) {
            baseColumns.push({
                key: 'action',
                header: <div>Action</div>,
                sortable: false,
                filterable: false,
                width: '120px',
                render: (item) => (
                    <div className="action-btn-group">
                        {canViewInvoiceDetails && (
                            <button className="action-btn" onClick={() => navigate(`/editor/${encryptId(item.id)}`)}>
                                View
                            </button>
                        )}
                        {canDeleteInvoice && (
                            <button
                                className="action-btn delete-btn"
                                onClick={() => handleDeleteInvoice(item.id)}
                                title={canDeleteInvoice ? "Delete Invoice" : deletePermissionDeniedMessage}
                                disabled={!canDeleteInvoice}
                            >
                                <Trash2 size={16} />
                            </button>
                        )}
                    </div>
                ),
            });
        }

        return baseColumns;
    }, [getUniqueValues, getStatusDots, navigate, user, canDeleteInvoice, handleDeleteInvoice, deletePermissionDeniedMessage, formatFileName]);

    if (!canViewInvoiceList) {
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

    if (!user) {
        return (
            <div className="processing-queue">
                <div className="queue-header">
                    <h2 className="queue-title">Loading Invoices...</h2>
                </div>
                <div className="empty-state">
                    <p>Please wait while your data is being loaded.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="processing-queue">
            <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} newestOnTop={false} closeOnClick rtl={false} pauseOnFocusLoss draggable pauseOnHover />
            <div className="queue-header">
                Invoice Queue ({advancedFilteredFiles.length} items)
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

                            <div className="filter-group">
                                <label>
                                    <User size={14} /> Vendor
                                </label>
                                <input
                                    type="text"
                                    placeholder="Search vendor..."
                                    value={filters.vendor}
                                    onChange={(e) =>
                                        setFilters((prev) => ({ ...prev, vendor: e.target.value }))
                                    }
                                />
                            </div>

                            <div className="filter-group">
                                <label>
                                    <span className="status-dot-label"></span> Status
                                </label>
                                <select
                                    value={filters.status}
                                    onChange={(e) =>
                                        setFilters((prev) => ({ ...prev, status: e.target.value }))
                                    }
                                >
                                    <option value="">All Statuses</option>
                                    {getUniqueValues('status').map((status) => (
                                        <option key={status} value={status}>
                                            {capitalizeStatus(status)}
                                        </option>
                                    ))}
                                </select>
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
                                if (displayKey === 'amount min') displayKey = 'Min Amount';
                                if (displayKey === 'amount max') displayKey = 'Max Amount';
                                if (displayKey === 'from date') displayKey = 'From Date';
                                if (displayKey === 'to date') displayKey = 'To Date';
                                if (displayKey === 'created at') displayKey = 'Created At';
                                if (displayKey === 'po number') displayKey = 'PO No.';
                                if (displayKey === 'po date') displayKey = 'PO Date';
                                if (displayKey === 'total amount') displayKey = 'Total Amount';

                                let displayValue = value;
                                if (key === 'status') displayValue = capitalizeStatus(value);
                                if (key === 'stage') displayValue = capitalizeStatus(value);

                                return (
                                    <span key={key} className="filter-tag">
                                        {capitalizeStatus(displayKey)}: {displayValue}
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

            <TableComponent
                data={advancedFilteredFiles}
                columns={columns}
                columnFilters={columnFilters}
                setColumnFilters={setColumnFilters}
                sortField={sortField}
                setSortField={setSortField}
                sortAsc={sortAsc}
                setSortAsc={setSortAsc}
                page={page}
                setPage={setPage}
                emptyMessage="No Invoices found matching your criteria."
            />

            {showConfirmDeleteModal && invoiceToDelete && (
                <div className="modal-overlay">
                    <div className="advanced-filter-panel">
                        <div className="advanced-filter-header">
                            <Info size={20} className="text-yellow-500 mr-3" />
                            <h3>Confirm Deletion</h3>
                        </div>
                        <p className="modal-body" style={{ marginBottom: '20px', color: 'var(--gray-700)' }}>
                            Are you sure you want to delete Purchase Order with ID: <span className="font-bold">{invoiceToDelete}</span>?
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
                                onClick={confirmDeleteInvoice}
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

export default ExtractionQueue;