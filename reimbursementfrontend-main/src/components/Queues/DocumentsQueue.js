import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ViewDocumentModal from '../View/ViewDocumentModal';
import {
    Search, Filter, X, ChevronDown, Calendar, FileText,
    User, Hash, Clock, ListFilter, DollarSign, Lock, Loader2
} from 'lucide-react';
import { useSelector } from 'react-redux';
import '../styles/ExtractionQueue.css';
import '../styles/AdvancedFilter.css';
import TableComponent from '../common/TableComponent';
import { canUserView } from '../../permissions';
import axios from 'axios';
import { encryptId } from '../../utils/cryptoUtils';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const PAGE_SIZE = 10;

const DocumentsQueue = () => {
    const [documents, setDocuments] = useState([]);
    const [page, setPage] = useState(1);
    const [modalOpen, setModalOpen] = useState(false);
    const [docUrl, setDocUrl] = useState('');
    const [docMimeType, setDocMimeType] = useState('');
    const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
    const [sortField, setSortField] = useState('createdAt');
    const [sortAsc, setSortAsc] = useState(false);
    const [loading, setLoading] = useState(true);

    const user = useSelector(state => state.auth.user);
    const token = user?.token;

    const [columnFilters, setColumnFilters] = useState({
        id: '',
        filePath: '',
        source: '',
        docType: '',
        createdAt: '',
        status: '',
        vendor: '',
        amount: '',
    });

    const [filters, setFilters] = useState({
        type: '',
        source: '',
        from_date: '',
        to_date: '',
        status: '',
        vendor: '',
        amount_min: '',
        amount_max: '',
    });

    const navigate = useNavigate();
    const canViewDocuments = user ? canUserView(user.role, '/documents') : false;

    useEffect(() => {
        const fetchDocuments = async () => {
            if (!user || !token || !canViewDocuments) {
                setLoading(false);
                return;
            }
            
            setLoading(true);
            
            let documentsUrl = `/api/v1/tables/ap_documents`;
            const config = {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            };
            
            if (user.role === 'account_user') {
                if (!user.user_id || !user.tenantId) {
                    console.warn('account_user user ID or tenant ID is missing. Skipping fetch.');
                    setLoading(false);
                    return;
                }
                documentsUrl += `?user_id=eq.${user.user_id}&tenant_id=eq.${user.tenantId}`;
            } else if (user.role === 'account_manager' || user.role === 'tenant_admin') {
                if (!user.tenantId) {
                    console.warn('Tenant ID is missing. Skipping fetch.');
                    setLoading(false);
                    return;
                }
                documentsUrl += `?tenant_id=eq.${user.tenantId}`;
            }
            
            // For super admin, no filter is applied to the URL, so the base URL is sufficient.
            
            try {
                const res = await axios.get(documentsUrl, config);
                const data = res.data;

                const formatted = data.map((doc) => {
                    const totalAmount = parseFloat(doc.amount || doc.total || 0);
                    const vendorName = doc.vendor || doc.vendor_name || 'Unknown Vendor';
                    const createdAt = doc.createdAt || doc.created_at || doc.date || new Date().toISOString();

                    return {
                        id: doc.doc_id || doc.id,
                        type: doc.doc_type || 'Document',
                        vendor: vendorName,
                        date: doc.date || '',
                        status: doc.status || 'uploaded',
                        amount: totalAmount,
                        filePath: doc.file_path || '',
                        source: doc.input_source || doc.source || 'Manual',
                        docType: doc.doc_type || 'Document',
                        createdAt: createdAt,
                        mimeType: doc.mime_type || '',
                    };
                });

                setDocuments(formatted);
            } catch (err) {
                console.error('Failed to fetch documents:', err);
                toast.error('Failed to fetch documents.');
            } finally {
                setLoading(false);
            }
        };

        fetchDocuments();
    }, [user, token, canViewDocuments]);

    const advancedFilteredDocuments = useMemo(() => {
        let result = [...documents];

        if (filters.type) result = result.filter(doc => doc.type === filters.type);
        if (filters.source) result = result.filter(doc => doc.source === filters.source);
        if (filters.status) result = result.filter(doc => doc.status === filters.status);
        if (filters.vendor) result = result.filter(doc => doc.vendor?.toLowerCase().includes(filters.vendor.toLowerCase()));
        if (filters.from_date) result = result.filter(doc => new Date(doc.date) >= new Date(filters.from_date));
        if (filters.to_date) result = result.filter(doc => new Date(doc.date) <= new Date(filters.to_date));
        if (filters.amount_min) result = result.filter(doc => doc.amount >= parseFloat(filters.amount_min));
        if (filters.amount_max) result = result.filter(doc => doc.amount <= parseFloat(filters.amount_max));

        return result;
    }, [documents, filters]);

    useEffect(() => {
        setPage(1);
    }, [advancedFilteredDocuments]);


    const statusColor = (status) => {
        const map = {
            uploaded: '#6366f1',
            'ocr_done': '#16a34a',
            reconciled: '#f59e0b',
            verified: '#10b981',
            received: '#3b82f6',
            created: '#8b5cf6',
            default: '#9ca3af',
        };
        return map[status] || map.default;
    };

    const openViewer = useCallback(async (relativePath, originalMimeType) => {
        if (!relativePath || !token) {
            setDocUrl('not-found');
            setDocMimeType('');
            setModalOpen(true);
            return;
        }

        try {
            const fullUrl = `/api/${relativePath.replace(/^\/+/, '')}`;
            
            const response = await axios.get(fullUrl, {
                headers: {
                    Authorization: `Bearer ${token}`
                },
                responseType: 'blob'
            });

            if (response.status !== 200) {
                throw new Error(`Failed to fetch file: ${response.statusText}`);
            }

            const fetchedMimeType = response.headers['content-type'] || originalMimeType || '';
            const url = URL.createObjectURL(response.data);

            setDocUrl(url);
            setDocMimeType(fetchedMimeType);
            setModalOpen(true);
        } catch (error) {
            console.error('Error fetching document for viewer:', error);
            setDocUrl('not-found');
            setDocMimeType('');
            setModalOpen(true);
        }
    }, [token]);

    useEffect(() => {
        return () => {
            if (docUrl && docUrl.startsWith('blob:')) {
                URL.revokeObjectURL(docUrl);
                setDocUrl('');
                console.log("Revoked object URL on modal close:", docUrl);
            }
        };
    }, [docUrl]);

    const clearAllFilters = () => {
        setFilters({ type: '', source: '', from_date: '', to_date: '', status: '', vendor: '', amount_min: '', amount_max: '' });
        setColumnFilters({ id: '', filePath: '', source: '', docType: '', createdAt: '', status: '', vendor: '', amount: '' });
    };

    const hasActiveFilters = Object.values(filters).some(v => v) || Object.values(columnFilters).some(v => v);

    const getUniqueValues = useCallback((field) => {
        return [...new Set(documents.map(doc => doc[field]).filter(val => val !== null && val !== undefined && val !== ''))];
    }, [documents]);

    const capitalizeStatus = (status) => {
        if (!status) return '';
        return String(status)
            .split(' ')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    };

    const formatFileName = useCallback((filePath) => {
        if (!filePath) return 'N/A';
        const fileNameWithExtension = filePath.split('/').pop();
        if (!fileNameWithExtension) return 'N/A';

        const uuidRegex = /(_|-)([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(\.[a-zA-Z0-9]+)?$/;
        const match = fileNameWithExtension.match(uuidRegex);

        if (match) {
            const prefixPart = fileNameWithExtension.substring(0, match.index);
            const extension = match[3] || '';
            return `${prefixPart}${extension}`;
        }
        return fileNameWithExtension;
    }, []);

    const formatDateForFilterDisplay = useCallback((dateString) => {
        if (!dateString) return '';
        const parts = dateString.split('/');
        if (parts.length === 3) {
            const [month, day, year] = parts;
            return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
        }
        return dateString;
    }, []);

    const columns = useMemo(() => [
        {
            key: 'id',
            header: <><Hash size={14} /> ID</>,
            sortable: true,
            filterable: true,
            width: '120px',
        },
        {
            key: 'filePath',
            header: <><FileText size={14} /> File Name</>,
            sortable: true,
            filterable: true,
            width: '150px',
            render: (item) => formatFileName(item.filePath),
        },
        {
            key: 'source',
            header: <><User size={14} /> Source</>,
            sortable: true,
            filterable: true,
            filterType: 'select',
            filterOptions: () => getUniqueValues('source'),
            width: '120px',
        },
        {
            key: 'docType',
            header: <><FileText size={14} /> Doc Type</>,
            sortable: true,
            filterable: true,
            filterType: 'select',
            filterOptions: () => getUniqueValues('type'),
            width: '150px',
        },
        {
            key: 'createdAt',
            header: <><Clock size={14} /> Created At</>,
            sortable: true,
            filterable: true,
            filterType: 'date',
            width: '150px',
            render: (item) => (
                item.createdAt
                    ? new Date(item.createdAt).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true
                    })
                    : '—'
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
                        border: `1px solid ${statusColor(item.status)}40`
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
                <button className="action-btn" onClick={() => openViewer(item.filePath, item.mimeType)}>View</button>
            ),
        },
    ], [getUniqueValues, openViewer, formatFileName]);

    if (!user || !canViewDocuments) {
        return (
            <div className="processing-queue">
                <div className="queue-header">
                    <h2 className="queue-title">Access Denied</h2>
                </div>
                <div className="empty-state">
                    <p>You do not have permission to view this page. Please contact your administrator.</p>
                </div>
            </div>
        );
    }
    
    if (loading) {
        return (
            <div className="processing-queue">
                <div className="queue-header">
                    <h2 className="queue-title">Loading Documents...</h2>
                </div>
                <div className="empty-state">
                    <p>Please wait while your data is being loaded.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="processing-queue">
            <div className="queue-header">
                All Documents ({advancedFilteredDocuments.length} items)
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
                            <h3><ListFilter size={20} /> Advanced Filters</h3>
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
                                <label><FileText size={14} /> Document Type</label>
                                <select
                                    value={filters.type}
                                    onChange={e => setFilters(prev => ({ ...prev, type: e.target.value }))}
                                >
                                    <option value="">All Types</option>
                                    {getUniqueValues('type').map(type => (
                                        <option key={type} value={type}>{type}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="filter-group">
                                <label><User size={14} /> Source</label>
                                <select
                                    value={filters.source}
                                    onChange={e => setFilters(prev => ({ ...prev, source: e.target.value }))}
                                >
                                    <option value="">All Sources</option>
                                    {getUniqueValues('source').map(source => (
                                        <option key={source} value={source}>{source}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="filter-group">
                                <label><span className="status-dot-label"></span> Status</label>
                                <select
                                    value={filters.status}
                                    onChange={e => setFilters(prev => ({ ...prev, status: e.target.value }))}
                                >
                                    <option value="">All Statuses</option>
                                    {getUniqueValues('status').map(status => (
                                        <option key={status} value={status}>{capitalizeStatus(status)}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="filter-group">
                                <label><Calendar size={14} /> Date From</label>
                                <input
                                    type="date"
                                    value={filters.from_date}
                                    onChange={e => setFilters(prev => ({ ...prev, from_date: e.target.value }))}
                                />
                            </div>

                            <div className="filter-group">
                                <label><Calendar size={14} /> Date To</label>
                                <input
                                    type="date"
                                    value={filters.to_date}
                                    onChange={e => setFilters(prev => ({ ...prev, to_date: e.target.value }))}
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
                        {Object.entries({ ...filters, ...columnFilters }).map(([key, value]) => {
                            if (!value) return null;

                            let displayKey = key.replace(/_/g, ' ');
                            if (displayKey === 'amount min') displayKey = 'Min Amount';
                            if (displayKey === 'amount max') displayKey = 'Max Amount';
                            if (displayKey === 'from date') displayKey = 'From Date';
                            if (displayKey === 'to date') displayKey = 'To Date';
                            if (displayKey === 'docType') displayKey = 'Doc Type';
                            if (displayKey === 'createdAt') displayKey = 'Created At';

                            let displayValue = value;
                            if (key === 'status' || key === 'docType') displayValue = capitalizeStatus(value);
                            if (key === 'createdAt') displayValue = formatDateForFilterDisplay(value);

                            return (
                                <span key={key} className="filter-tag">
                                    {capitalizeStatus(displayKey)}: {displayValue}
                                    <button
                                        onClick={() => {
                                            if (key in filters) {
                                                setFilters(prev => ({ ...prev, [key]: '' }));
                                            } else {
                                                setColumnFilters(prev => ({ ...prev, [key]: '' }));
                                            }
                                        }}
                                    >
                                        <X size={12} />
                                    </button>
                                </span>
                            );
                        })}
                        <button className="clear-all-tag" onClick={clearAllFilters}>
                            Clear All <X size={14} />
                        </button>
                    </div>
                </div>
            )}

            <TableComponent
                data={advancedFilteredDocuments}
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
            />

            <ViewDocumentModal
                isOpen={modalOpen}
                onRequestClose={() => {
                    setModalOpen(false);
                    if (docUrl && docUrl.startsWith('blob:')) {
                        URL.revokeObjectURL(docUrl);
                        setDocUrl('');
                        console.log("Revoked object URL on modal close:", docUrl);
                    }
                }}
                fileUrl={docUrl}
                mimeType={docMimeType}
            />
        </div>
    );
};

export default DocumentsQueue;
