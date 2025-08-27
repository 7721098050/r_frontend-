import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ViewDocumentModal from '../View/ViewDocumentModal';
import {
    Search, Filter, X, ChevronDown, Calendar, FileText,
    User, Hash, Clock, ListFilter, DollarSign,
    Lock, // Added for permission denied view
    Loader2, // For loading state
} from 'lucide-react';
import { useSelector } from 'react-redux'; // Import useSelector
import { canUserView } from '../../permissions'; // Import permissions helper
import '../styles/ExtractionQueue.css';
import '../styles/AdvancedFilter.css';
import TableComponent from '../common/TableComponent';
import { encryptId } from '../../utils/cryptoUtils'; // Import crypto utils
import axios from 'axios';

const PAGE_SIZE = 10;

const ReconQueue = () => {
    const [files, setFiles] = useState([]);
    const [page, setPage] = useState(1);
    const [sortField, setSortField] = useState('created_at');
    const [sortAsc, setSortAsc] = useState(false);
    const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
    const [loading, setLoading] = useState(true);

    const user = useSelector(state => state.auth.user);
    const token = user?.token;

    const [hasViewPermission, setHasViewPermission] = useState(false);

    const [columnFilters, setColumnFilters] = useState({
        id: '',
        invoice_number: '',
        vendor: '',
        created_at: '',
        status: '',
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

    useEffect(() => {
        if (user) {
            setHasViewPermission(canUserView(user.role, '/reconcile_queue'));
        }
    }, [user]);

    useEffect(() => {
        const fetchReconData = async () => {
            if (!user || !hasViewPermission || !token) {
                setLoading(false);
                return;
            }
            
            setLoading(true);

            const tenantId = user.tenantId;
            if (!tenantId) {
                console.error('❌ Missing tenant ID in sessionStorage');
                setLoading(false);
                return;
            }

            let url = `/api/v1/tables/ap_reconcile`;
            if (user.role === 'account_user' || user.role === 'account_manager' || user.role === 'tenant_admin') {
                url += `?tenant_id=${tenantId}`;
            }

            try {
                const response = await axios.get(url, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });
                const data = response.data;

                const formatted = data.map((entry, idx) => ({
                    id: entry.doc_id || `INV-${idx + 1}`,
                    invoice_number: entry.invoice_id || `N/A-${idx + 1}`,
                    vendor: entry.vendor || 'Unknown Vendor',
                    total_amount: parseFloat(entry.amount) || 0,
                    invoice_date: entry.date || '',
                    created_at: entry.timestamp || new Date().toISOString(),
                    match_confidence: entry.match_confidence || 85 + (idx % 15),
                    status: entry.status || 'extracted',
                    stage: entry.stage || 'New',
                    filePath: entry.filePath || '',
                }));

                setFiles(formatted);
            } catch (error) {
                console.error('Failed to fetch reconciliation data:', error);
            } finally {
                setLoading(false);
            }
        };

        if (user && hasViewPermission) {
            fetchReconData();
        }
    }, [user, hasViewPermission, token]);

    const advancedFilteredFiles = useMemo(() => {
        let result = [...files];

        if (filters.status) {
            result = result.filter((f) => f.status === filters.status);
        }
        if (filters.vendor) {
            result = result.filter((f) =>
                f.vendor.toLowerCase().includes(filters.vendor.toLowerCase())
            );
        }
        if (filters.from_date) {
            result = result.filter(
                (f) =>
                    new Date(f.created_at?.split('T')[0]) >= new Date(filters.from_date)
            );
        }
        if (filters.to_date) {
            result = result.filter(
                (f) =>
                    new Date(f.created_at?.split('T')[0]) <= new Date(filters.to_date)
            );
        }
        if (filters.amount_min) {
            result = result.filter(
                (f) => f.total_amount >= parseFloat(filters.amount_min)
            );
        }
        if (filters.amount_max) {
            result = result.filter(
                (f) => f.total_amount <= parseFloat(filters.amount_max)
            );
        }
        if (filters.po_number) {
            result = result.filter(
                (f) => f.po_number?.toLowerCase().includes(filters.po_number.toLowerCase())
            );
        }
        return result;
    }, [files, filters]);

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
                    .map((file) => file[field])
                    .filter((val) => val !== null && val !== undefined && val !== '')
            ),
        ];
    }, [files]);

    const statusColor = (status) => {
        switch (status) {
            case 'queued for matching':
                return '#f39c12';
            case 'extracted':
                return '#3498db';
            case 'reconciled':
                return '#8e44ad';
            case 'verified':
                return '#27ae60';
            case 'rejected':
                return '#e74c3c';
            default:
                return '#95a5a6';
        }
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
                    let isRejectedStage = stage === 'Upload' && currentStage.toLowerCase() === 'rejected';

                    if (isRejectedStage) {
                        dotColor = '#e74c3c';
                        lineColor = '#e74c3c';
                    } else if (isCompleted) {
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
                                    {isRejectedStage && <span className="dot-x">X</span>}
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
            .split(' ')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    };

    const columns = useMemo(() => [
        {
            key: 'id',
            header: <><Hash size={14} /> ID</>,
            sortable: true,
            filterable: true,
            width: '120px',
        },
        {
            key: 'invoice_number',
            header: <><FileText size={14} /> Invoice No.</>,
            sortable: true,
            filterable: true,
            width: '150px',
        },
        {
            key: 'vendor',
            header: <><User size={14} /> Vendor</>,
            sortable: true,
            filterable: true,
            width: '120px',
        },
        {
            key: 'created_at',
            header: <><Clock size={14} /> Created On</>,
            sortable: true,
            filterable: true,
            filterType: 'date',
            width: '150px',
            render: (item) => (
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
                )
            ),
        },
       
        {
            key: 'stage',
            header: <div>Stage</div>,
            sortable: true,
            filterable: true,
            filterType: 'select',
            filterOptions: () => ['New', 'Review', 'Reconcile', 'Upload'],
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
                    {capitalizeStatus(item.status)}
                </span>
            ),
        },
        {
            key: 'action',
            header: <div>Action</div>,
            sortable: false,
            filterable: false,
            width: '80px',
            render: (item) => (
                <button className="action-btn" onClick={() => navigate(`/reconcile_queue/${encryptId(item.id)}`)}>
                    View
                </button>
            ),
        },
    ], [getUniqueValues, getStatusDots, navigate]);

    if (!user) {
        return (
            <div className="processing-queue">
                <div className="queue-header">
                    <h2 className="queue-title">Loading...</h2>
                </div>
                <div className="empty-state">
                    <p>Please wait while your data is being loaded.</p>
                </div>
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
                Reconciliation Queue ({advancedFilteredFiles.length} items)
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
                                    <Hash size={14} /> PO Number
                                </label>
                                <input
                                    type="text"
                                    placeholder="Search PO number..."
                                    value={filters.po_number}
                                    onChange={(e) =>
                                        setFilters((prev) => ({ ...prev, po_number: e.target.value }))
                                    }
                                />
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
                                if (displayKey === 'created at') displayKey = 'Created At';
                                if (displayKey === 'invoice number') displayKey = 'Invoice No.';
                                if (displayKey === 'po number') displayKey = 'PO No.';
                                if (displayKey === 'invoice date') displayKey = 'Invoice Date';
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

            {loading ? (
                <div className="loading-state-container">
                    <Loader2 className="animate-spin" size={36} />
                    <p>Loading reconciliation queue...</p>
                </div>
            ) : (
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
                    emptyMessage="No documents found matching your criteria."
                    onRowClick={(item) => navigate(`/reconcile_queue/${encryptId(item.id)}`)}
                />
            )}
        </div>
    );
};

export default ReconQueue;