import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ViewDocumentModal from '../View/ViewDocumentModal';
import {
    Search,
    Filter,
    X,
    ChevronDown,
    Calendar,
    User,
    Hash,
    DollarSign,
    ListFilter,
    Lock,
    Loader2,
} from 'lucide-react';
import '../styles/ExtractionQueue.css';
import '../styles/AdvancedFilter.css';
import TableComponent from '../common/TableComponent';
import { canUserView } from '../../permissions';
import axios from 'axios';
import { encryptId } from '../../utils/cryptoUtils';
import { useSelector } from 'react-redux';
import { toast, ToastContainer } from 'react-toastify';

const PAGE_SIZE = 10;

const FinalQueue = () => {
    // State to hold the invoices data, including document details
    const [invoices, setInvoices] = useState([]);
    const [page, setPage] = useState(1);
    const [modalOpen, setModalOpen] = useState(false);
    const [docUrl, setDocUrl] = useState('');
    const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
    const [sortField, setSortField] = useState('date');
    const [sortAsc, setSortAsc] = useState(false);
    const [loading, setLoading] = useState(true);

    const user = useSelector(state => state.auth.user);
    const token = user?.token;
    const hasViewPermission = user ? canUserView(user.role, '/final_queue') : false;

    // State for column-specific and advanced filters
    const [columnFilters, setColumnFilters] = useState({
        invoice_id: '',
        invoice_no: '',
        po_no: '',
        vendor_name: '',
        invoice_date: '',
        file_path: '',
        created_at: '',
        status: '',
        total: '',
    });

    const [filters, setFilters] = useState({
        from_date: '',
        to_date: '',
        vendor: '',
        status: '',
        amount_min: '',
        amount_max: '',
    });

    // Fetches and processes invoice and document data
    useEffect(() => {
        const fetchData = async () => {
            if (!user || !hasViewPermission || !token) {
                setLoading(false);
                return;
            }

            setLoading(true);

            let invoicesUrl = `/api/v1/tables/ap_invoices`;
            const config = {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            };

            // Add tenant filter for non-admin users
            if (user.role === 'account_manager' || user.role === 'tenant_admin' || user.role === 'account_user') {
                invoicesUrl += `?tenant_id=eq.${user.tenantId}`;
            }

            try {
                // Step 1: Fetch all invoices from the ap_invoices table
                const invRes = await axios.get(invoicesUrl, config);
                const allInvoices = invRes.data;

                // Filter invoices to include only the requested statuses
                const completedInvoices = allInvoices.filter((inv) =>
                    ['error', 'rejected', 'approved', 'uploaded', 'upload', 'reviewed'].includes(inv.status)
                );

                // Step 2: Fetch corresponding document details for each invoice
                const documentsPromises = completedInvoices.map(inv =>
                    axios.get(`/api/v1/tables/ap_documents?doc_id=eq.${inv.doc_id}`, config)
                        .then(docRes => docRes.data[0] || null) // Get the first document or null if not found
                        .catch(err => {
                            console.error(`Failed to fetch document for invoice ID ${inv.invoice_id}:`, err);
                            return null;
                        })
                );

                const documents = await Promise.all(documentsPromises);

                // Step 3: Combine invoice and document data
                const populatedData = completedInvoices.map((inv, index) => {
                    const doc = documents[index] || {}; // Use an empty object if no document found
                    
                    const vendorName = inv.vendor_name || 'N/A';
                    const totalAmount = parseFloat(inv.extracted_data?.total_amount || 0);
                    const invoiceDate = inv.invoice_date || 'N/A';
                    const invoiceNumber = inv.invoice_no || 'N/A';
                    const poNumber = inv.po_no || 'N/A';
                    const fileName = doc.file_path || 'N/A';
                    const createdOn = doc.created_at || 'N/A';

                    return {
                        ...inv,
                        invoice_id: inv.invoice_id,
                        vendor_name: vendorName,
                        total: totalAmount,
                        invoice_date: invoiceDate,
                        invoice_no: invoiceNumber,
                        po_no: poNumber,
                        file_name: fileName,
                        created_at: createdOn,
                        file_path: doc.file_path || '', // Use the file_path from the document table
                    };
                });

                setInvoices(populatedData);
            } catch (error) {
                console.error('Failed to fetch or process invoice data:', error);
                toast.error('Failed to fetch invoices.');
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [user, hasViewPermission, token]);

    // Function to get unique values for filter options
    const getUniqueValues = (field) => {
        return [
            ...new Set(
                invoices
                    .map((inv) => inv[field])
                    .filter((val) => val !== null && val !== undefined && val !== '')
            ),
        ];
    };
    
    // Updated status color map to include new statuses
    const statusColor = (status) => {
        const map = {
            uploaded: '#6366f1',
            reconciled: '#10b981',
            verified: '#10b981',
            matched: '#10b981',
            approved: '#27ae60', // Green for approved
            error: '#ef4444', // Red for error
            rejected: '#f97316', // Orange for rejected
            default: '#9ca3af',
        };
        // Normalize status to lowercase for the map lookup
        return map[String(status).toLowerCase()] || map.default;
    };

    const openViewer = useCallback(async (url) => {
        if (!url || !token) {
            console.warn('No document available or token missing for this entry.');
            toast.error('Cannot view document: missing file path or authentication token.');
            return;
        }
        try {
            const response = await axios.get(`/api/${url}`, {
                headers: { Authorization: `Bearer ${token}` },
                responseType: 'blob'
            });
            const blobUrl = URL.createObjectURL(response.data);
            setDocUrl(blobUrl);
            setModalOpen(true);
        } catch (error) {
            console.error('Error fetching file for viewer:', error);
            toast.error('Failed to load document for viewing.');
        }
    }, [token]);

    const capitalizeStatus = (status) => {
        if (!status) return '';
        return String(status)
            .split(' ')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    };
    
    // Updated function to format the file name, handling both path separators and UUIDs
    const formatFileName = useCallback((filePath) => {
        if (!filePath) return 'N/A';
        // Normalize the file path by replacing backslashes with forward slashes
        const normalizedPath = filePath.replace(/\\/g, '/');
        // Get the last part of the normalized path, which is the file name
        const fileName = normalizedPath.split('/').pop();
        if (!fileName) return 'N/A';

        // Regex to match a UUID preceded by an underscore or hyphen at the end of the filename.
        // This pattern allows for a prefix and an optional file extension.
        const uuidRegex = /(_|-)([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(\.[a-zA-Z0-9]+)?$/;
        const match = fileName.match(uuidRegex);

        if (match) {
            // If a UUID is found, remove it and return the cleaned file name with the original extension.
            const prefixPart = fileName.substring(0, match.index);
            const extension = match[3] || '';
            return `${prefixPart}${extension}`;
        }
        
        // If no UUID is found, return the original file name.
        return fileName;
    }, []);

    const clearAllFilters = () => {
        setFilters({
            from_date: '',
            to_date: '',
            vendor: '',
            status: '',
            amount_min: '',
            amount_max: '',
        });
        setColumnFilters({ 
            invoice_id: '', 
            invoice_no: '',
            po_no: '',
            vendor_name: '', 
            invoice_date: '', 
            file_path: '',
            created_at: '',
            status: '', 
            total: '' 
        });
    };

    const hasActiveFilters =
        Object.values(filters).some((v) => v) ||
        Object.values(columnFilters).some((v) => v);

    const advancedFilteredInvoices = useMemo(() => {
        let result = [...invoices];
        if (filters.status) result = result.filter(inv => inv.status.toLowerCase() === filters.status.toLowerCase());
        if (filters.vendor) result = result.filter(inv => inv.vendor_name.toLowerCase().includes(filters.vendor.toLowerCase()));
        if (filters.from_date) result = result.filter(inv => new Date(inv.invoice_date) >= new Date(filters.from_date));
        if (filters.to_date) result = result.filter(inv => new Date(inv.invoice_date) <= new Date(filters.to_date));
        if (filters.amount_min) result = result.filter(inv => inv.total >= parseFloat(filters.amount_min));
        if (filters.amount_max) result = result.filter(inv => inv.total <= parseFloat(filters.amount_max));
        return result;
    }, [invoices, filters]);

    // Define the columns for the table, including the new columns
    const columns = useMemo(() => [
        {
            key: 'invoice_id',
            header: <><Hash size={14} /> ID</>,
            sortable: true,
            filterable: true,
            width: '80px',
        },
        {
            key: 'invoice_no',
            header: <><Hash size={14} /> INV NO</>,
            sortable: true,
            filterable: true,
            width: '120px',
        },
        {
            key: 'po_no',
            header: <><ListFilter size={14} /> PO NO</>,
            sortable: true,
            filterable: true,
            width: '120px',
        },
        {
            key: 'vendor_name',
            header: <><User size={14} /> Vendor</>,
            sortable: true,
            filterable: true,
            width: '150px',
        },
        {
            key: 'invoice_date',
            header: <><Calendar size={14} /> INV DATE</>,
            sortable: true,
            filterable: true,
            filterType: 'date',
            width: '150px',
            render: (item) => (item.invoice_date ? new Date(item.invoice_date).toLocaleDateString('en-GB') : '—'),
        },
        {
            key: 'file_name',
            header: <>FILE NAME</>,
            sortable: true,
            filterable: true,
            width: '200px',
            render: (item) => (formatFileName(item.file_path) || '—'),
        },
        {
            key: 'created_at',
            header: <>CREATED ON</>,
            sortable: true,
            filterable: true,
            filterType: 'date',
            width: '150px',
            render: (item) => (
                <>
                    {item.created_at ? new Date(item.created_at).toLocaleDateString('en-GB') : '—'}
                    <br />
                    {item.created_at ? new Date(item.created_at).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                    }) : ''}
                </>
            ),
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
                    {capitalizeStatus(item.status)}
                </span>
            ),
        },
        {
            key: 'action',
            header: <div>ACTION</div>,
            sortable: false,
            filterable: false,
            width: '80px',
            render: (item) => (
                <button className="action-btn" onClick={() => openViewer(item.file_path)}>
                    View
                </button>
            ),
        },
    ], [invoices, openViewer, getUniqueValues, formatFileName]);

    if (!user || loading) {
        return (
            <div className="loading-state-container">
                <Loader2 className="animate-spin" size={36} />
                <p>Loading Approved Invoices...</p>
            </div>
        );
    }
    
    if (!hasViewPermission) {
        return (
            <div className="permission-denied-container">
                <Lock size={48} className="permission-denied-icon" />
                <h2 className="permission-denied-title">Permission Denied</h2>
                <p className="permission-denied-message">
                    You do not have access to this page. Please contact your administrator
                    if you believe this is an error.
                </p>
            </div>
        );
    }

    return (
        <div className="processing-queue">
            <div className="queue-header">
                Final Invoices ({advancedFilteredInvoices.length} items)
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
                            transition: 'transform 0.2s ease',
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
                                <label>
                                    <Calendar size={14} /> From Date
                                </label>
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
                                <label>
                                    <Calendar size={14} /> To Date
                                </label>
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

                            <div className="filter-group">
                                <label>
                                    <DollarSign size={14} /> Min Amount
                                </label>
                                <input
                                    type="number"
                                    placeholder="Min amount..."
                                    value={filters.amount_min}
                                    onChange={(e) =>
                                        setFilters((prev) => ({
                                            ...prev,
                                            amount_min: e.target.value,
                                        }))
                                    }
                                />
                            </div>

                            <div className="filter-group">
                                <label>
                                    <DollarSign size={14} /> Max Amount
                                </label>
                                <input
                                    type="number"
                                    placeholder="Max amount..."
                                    value={filters.amount_max}
                                    onChange={(e) =>
                                        setFilters((prev) => ({
                                            ...prev,
                                            amount_max: e.target.value,
                                        }))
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
                                if (displayKey === 'amount min') displayKey = 'Min Amount';
                                if (displayKey === 'amount max') displayKey = 'Max Amount';
                                if (displayKey === 'from date') displayKey = 'From Date';
                                if (displayKey === 'to date') displayKey = 'To Date';
                                if (displayKey === 'total') displayKey = 'Amount';

                                let displayValue = value;
                                if (key === 'status') displayValue = capitalizeStatus(value);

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
                data={advancedFilteredInvoices}
                columns={columns}
                columnFilters={columnFilters}
                setColumnFilters={setColumnFilters}
                sortField={sortField}
                setSortField={setSortField}
                sortAsc={sortAsc}
                setSortAsc={setSortAsc}
                page={page}
                setPage={setPage}
                onRowClick={(item) => console.log('Row clicked:', item)}
                emptyMessage="No final invoices found matching your criteria."
            />

            <ViewDocumentModal
                isOpen={modalOpen}
                onRequestClose={() => {
                    setModalOpen(false);
                    if (docUrl && docUrl.startsWith('blob:')) {
                        URL.revokeObjectURL(docUrl);
                        setDocUrl('');
                        console.log('Revoked object URL on modal close:', docUrl);
                    }
                }}
                fileUrl={docUrl}
            />
        </div>
    );
};

export default FinalQueue;
