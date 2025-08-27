import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ViewDocumentModal from '../View/ViewDocumentModal';
import TableComponent from '../common/TableComponent';
import {
    Search, Filter, X, ChevronDown, Calendar, FileText, User, Hash, Clock, ListFilter, DollarSign, Archive, FileInput, Download, Eye, Loader2, FileDown, Layers, CheckCircle, Hourglass, XCircle, Lock,
} from 'lucide-react';
import { canUserView } from '../../permissions';
import { useSelector } from 'react-redux';
import axios from 'axios';
import '../styles/reports.css';
import '../styles/AdvancedFilter.css';
import classNames from 'classnames';

const Reports = () => {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('documents');
    const [loadingDocs, setLoadingDocs] = useState(true);
    const [loadingInvoices, setLoadingInvoices] = useState(true);
    const [docDocuments, setDocDocuments] = useState([]);
    const [docFiltered, setDocFiltered] = useState([]);
    const [docPage, setDocPage] = useState(1);
    const [docModalOpen, setDocModalOpen] = useState(false);
    const [docUrl, setDocUrl] = useState('');
    const [docMimeType, setDocMimeType] = useState('');
    const [docShowAdvancedFilter, setDocShowAdvancedFilter] = useState(false);
    const [docSortField, setDocSortField] = useState('createdAt');
    const [docSortAsc, setDocSortAsc] = useState(false);
    const [docColumnFilters, setDocColumnFilters] = useState({
        id: '',
        filePath: '',
        source: '',
        docType: '',
        createdAt: '',
        status: '',
    });
    const [docFilters, setDocFilters] = useState({
        type: '',
        source: '',
        from_date: '',
        to_date: '',
        status: '',
        vendor: '',
        amount_min: '',
        amount_max: '',
    });
    const [invFiles, setInvFiles] = useState([]);
    const [invFiltered, setInvFiltered] = useState([]);
    const [invPage, setInvPage] = useState(1);
    const [invShowAdvancedFilter, setInvShowAdvancedFilter] = useState(false);
    const [invSortField, setInvSortField] = useState('created_at');
    const [invSortAsc, setInvSortAsc] = useState(false);
    const [invColumnFilters, setInvColumnFilters] = useState({
        id: '',
        invoice_number: '',
        vendor: '',
        created_at: '',
        status: '',
        po_number: '',
        total_amount: '',
    });
    const [invFilters, setInvFilters] = useState({
        from_date: '',
        to_date: '',
        vendor: '',
        status: '',
        amount_min: '',
        amount_max: '',
    });

    const user = useSelector(state => state.auth.user);
    const token = user?.token;
    const hasViewPermission = user ? canUserView(user.role, '/reports') : false;

    const statusColor = (status) => {
        const map = {
            uploaded: '#6366f1',
            ocr_done: '#16a34a',
            reconciled: '#f59e0b',
            verified: '#10b981',
            received: '#3b82f6',
            created: '#8b5cf6',
            draft_saved: '#94a3b8',
            unknown: '#9ca3af',
            default: '#9ca3af',
        };
        return map[status] || map.default;
    };

    const capitalizeStatus = (status) =>
        String(status || '')
            .replace(/_/g, ' ')
            .split(' ')
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');

    const getUniqueValues = useCallback((dataSource, field) => {
        return [...new Set(dataSource.map((item) => item[field]).filter(Boolean))];
    }, []);

    const getStatusDots = (status) => {
        const steps = ['uploaded', 'ocr_done', 'verified', 'reconciled'];
        const currentStepIndex = steps.findIndex((step) =>
            status.toLowerCase().includes(step.toLowerCase())
        );
        return (
            <div className="status-tracker">
                {steps.map((step, index) => (
                    <div key={step} className="tracker-step">
                        <div className="tooltip-wrapper">
                            <div
                                className={`dot ${index <= currentStepIndex ? 'filled' : ''}`}
                            />
                            <span className="tooltip-text">{capitalizeStatus(step)}</span>
                        </div>
                        {index < steps.length - 1 && (
                            <div
                                className={`line ${index < currentStepIndex ? 'active' : ''}`}
                            />
                        )}
                    </div>
                ))}
            </div>
        );
    };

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

    useEffect(() => {
        const fetchAllData = async () => {
            if (!user || !hasViewPermission || !token) {
                setLoadingDocs(false);
                setLoadingInvoices(false);
                return;
            }

            const config = {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            };
            let docsUrl = `/api/v1/tables/ap_documents`;
            let invoicesUrl = `/api/v1/tables/ap_invoices`;

            if (user.role === 'account_user') {
                docsUrl += `?user_id=eq.${user.id}`;
                invoicesUrl += `?user_id=eq.${user.id}`;
            } else if (user.role === 'account_manager' || user.role === 'tenant_admin') {
                docsUrl += `?tenant_id=eq.${user.tenantId}`;
                invoicesUrl += `?tenant_id=eq.${user.tenantId}`;
            }

            setLoadingDocs(true);
            try {
                const res = await axios.get(docsUrl, config);
                const data = res.data;
                const formatted = data.map((doc) => ({
                    id: doc.doc_id || doc.id,
                    type: doc.doc_type || 'Document',
                    vendor: doc.vendor || doc.vendor_name || 'Unknown Vendor',
                    date: doc.date || '',
                    status: doc.status || 'uploaded',
                    amount: parseFloat(doc.amount || doc.total || 0),
                    filePath: doc.file_path || '',
                    source: doc.input_source || doc.source || 'Manual',
                    docType: doc.doc_type || 'Document',
                    createdAt:
                        doc.createdAt ||
                        doc.created_at ||
                        doc.date ||
                        new Date().toISOString(),
                    mimeType: doc.mime_type || 'application/pdf',
                }));
                setDocDocuments(formatted);
            } catch (err) {
                console.error('Failed to fetch documents:', err);
            } finally {
                setLoadingDocs(false);
            }

            setLoadingInvoices(true);
            try {
                const response = await axios.get(invoicesUrl, config);
                const data = response.data;
                const formatted = data.map((inv) => {
                    const ocrData = inv.extracted_data || {};
                    return {
                        id: inv.doc_id || inv.invoice_no || ocrData.invoiceNumber || '—',
                        invoice_number:
                            inv.invoice_no ||
                            ocrData.invoiceNumber ||
                            ocrData.invoiceId ||
                            '—',
                        vendor:
                            inv.vendor_name ||
                            ocrData.vendor ||
                            ocrData.Name ||
                            ocrData.businessName ||
                            'Unknown',
                        total_amount: parseFloat(
                            ocrData.grandTotal || ocrData.Grand_Total || ocrData.amount || 0
                        ),
                        po_number: inv.po_no || ocrData.poNumber || ocrData.Order_No || '—',
                        invoice_date:
                            inv.invoice_date || ocrData.date || ocrData.invoiceDate || '',
                        file_name: `${inv.invoice_no || inv.doc_id || 'invoice'}.pdf`,
                        created_at: inv.created_at || '',
                        status: inv.status || 'unknown',
                        filePath: inv.file_path || '',
                        mimeType: 'application/pdf',
                    };
                });
                setInvFiles(formatted);
            } catch (err) {
                console.error('Failed to fetch invoices:', err);
            } finally {
                setLoadingInvoices(false);
            }
        };

        if (user && hasViewPermission) {
            fetchAllData();
        }
    }, [user, hasViewPermission, token]);

    useEffect(() => {
        if (docShowAdvancedFilter || invShowAdvancedFilter) {
            document.body.classList.add('modal-open');
        } else {
            document.body.classList.remove('modal-open');
        }
        return () => {
            document.body.classList.remove('modal-open');
        };
    }, [docShowAdvancedFilter, invShowAdvancedFilter]);


    const filteredAndSortedDocuments = useMemo(() => {
        let result = [...docDocuments];
        if (docFilters.type)
            result = result.filter((doc) => doc.type === docFilters.type);
        if (docFilters.source)
            result = result.filter((doc) => doc.source === docFilters.source);
        if (docFilters.status)
            result = result.filter((doc) => doc.status === docFilters.status);
        if (docFilters.vendor)
            result = result.filter((doc) =>
                doc.vendor?.toLowerCase().includes(docFilters.vendor.toLowerCase())
            );
        if (docFilters.from_date)
            result = result.filter(
                (doc) => new Date(doc.date) >= new Date(docFilters.from_date)
            );
        if (docFilters.to_date)
            result = result.filter(
                (doc) => new Date(doc.date) <= new Date(docFilters.to_date)
            );
        if (docFilters.amount_min)
            result = result.filter(
                (doc) => doc.amount >= parseFloat(docFilters.amount_min)
            );
        if (docFilters.amount_max)
            result = result.filter(
                (doc) => doc.amount <= parseFloat(docFilters.amount_max)
            );
        return result;
    }, [docDocuments, docFilters]);

    useEffect(() => {
        setDocFiltered(filteredAndSortedDocuments);
        setDocPage(1);
    }, [filteredAndSortedDocuments]);

    const openViewer = useCallback(async (relativePath, originalMimeType) => {
        if (!relativePath || !token) {
            setDocUrl('not-found');
            setDocMimeType('');
            setDocModalOpen(true);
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
            if (response.status !== 200)
                throw new Error(`Failed to fetch file: ${response.statusText}`);
            const fetchedMimeType = response.headers['content-type'] || originalMimeType || '';
            const blob = response.data;
            const url = URL.createObjectURL(blob);
            setDocUrl(url);
            setDocMimeType(fetchedMimeType);
            setDocModalOpen(true);
        } catch (error) {
            console.error('Error fetching document for viewer:', error);
            setDocUrl('not-found');
            setDocMimeType('');
            setDocModalOpen(true);
        }
    }, [token]);

    const downloadFile = useCallback(async (relativePath, fileName, mimeType) => {
        if (!relativePath || !token) {
            console.error('File path or token is not available for download.');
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
            if (response.status !== 200)
                throw new Error(`Failed to fetch file: ${response.statusText}`);
            const blob = response.data;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName || 'download';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Error downloading file:', error);
            console.error('Failed to download file. Please try again.');
        }
    }, [token]);

    const downloadDocumentsCSV = useCallback(() => {
        const headers = [
            'ID',
            'File Path',
            'Source',
            'Doc Type',
            'Created At',
            'Status',
            'Vendor',
            'Amount',
        ];
        const rows = docFiltered.map((doc) => [
            doc.id,
            doc.filePath,
            doc.source,
            doc.docType,
            doc.createdAt ? new Date(doc.createdAt).toLocaleString('en-IN') : '',
            capitalizeStatus(doc.status),
            doc.vendor,
            doc.amount,
        ]);

        let csvContent = headers.join(',') + '\n';
        rows.forEach((row) => {
            csvContent += row.map((e) => `"${e}"`).join(',') + '\n';
        });

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', 'documents_report.csv');
        link.click();
        URL.revokeObjectURL(url);
    }, [docFiltered]);

    useEffect(() => {
        return () => {
            if (docUrl && docUrl.startsWith('blob:')) {
                URL.revokeObjectURL(docUrl);
                setDocUrl('');
            }
        };
    }, [docUrl]);

    const clearAllDocFilters = () => {
        setDocFilters({
            type: '',
            source: '',
            from_date: '',
            to_date: '',
            status: '',
            vendor: '',
            amount_min: '',
            amount_max: '',
        });
        setDocColumnFilters({
            id: '',
            filePath: '',
            source: '',
            docType: '',
            createdAt: '',
            status: '',
        });
    };

    const hasActiveDocFilters = useMemo(
        () =>
            Object.values(docFilters).some((v) => v) ||
            Object.values(docColumnFilters).some((v) => v),
        [docFilters, docColumnFilters]
    );

    const documentColumns = useMemo(() => [
        {
            key: 'id',
            header: <><Hash size={14} /> ID</>,
            sortable: true,
            filterable: true,
            filterType: 'text',
            width: '100px',
        },
        {
            key: 'filePath',
            header: <><FileText size={14} /> File Name</>,
            sortable: true,
            filterable: true,
            filterType: 'text',
            render: (item) => (
                <span title={item.filePath}>
                    {cleanFileName(item.filePath)}
                </span>
            ),
            width: '200px',
        },
        {
            key: 'source',
            header: <><User size={14} /> Source</>,
            sortable: true,
            filterable: true,
            filterType: 'select',
            filterOptions: () => getUniqueValues(docDocuments, 'source'),
        },
        {
            key: 'docType',
            header: <><FileText size={14} /> Doc Type</>,
            sortable: true,
            filterable: true,
            filterType: 'select',
            filterOptions: () => getUniqueValues(docDocuments, 'type'),
        },
        {
            key: 'createdAt',
            header: <><Clock size={14} /> Created At</>,
            sortable: true,
            filterable: true,
            filterType: 'date',
            render: (item) => item.createdAt ? new Date(item.createdAt).toLocaleString('en-IN') : '—',
        },
        {
            key: 'status',
            header: <><span className="status-dot-label"></span> Status</>,
            sortable: true,
            filterable: true,
            filterType: 'select',
            filterOptions: () => getUniqueValues(docDocuments, 'status'),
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
            key: 'actions',
            header: 'Actions',
            sortable: false,
            filterable: false,
            render: (item) => (
                <td className="action-buttons">
                    <button
                        className="icon-action-btn view-btn"
                        onClick={(e) => { e.stopPropagation(); openViewer(item.filePath, item.mimeType); }}
                        title="View Document"
                    >
                        <Eye size={18} />
                    </button>
                    <button
                        className="icon-action-btn download-btn"
                        onClick={(e) => { e.stopPropagation(); downloadFile(item.filePath, `${item.id}.${item.mimeType.split('/')[1] || 'pdf'}`, item.mimeType); }}
                        title="Download Document"
                    >
                        <Download size={18} />
                    </button>
                </td>
            ),
            width: '120px',
        },
    ], [docDocuments, getUniqueValues, openViewer, downloadFile, cleanFileName]);


    const filteredAndSortedInvoices = useMemo(() => {
        let result = [...invFiles];
        if (invFilters.status)
            result = result.filter((f) => f.status === invFilters.status);
        if (invFilters.vendor)
            result = result.filter((f) =>
                f.vendor.toLowerCase().includes(invFilters.vendor.toLowerCase())
            );
        if (invFilters.from_date)
            result = result.filter(
                (f) => new Date(f.invoice_date) >= new Date(invFilters.from_date)
            );
        if (invFilters.to_date)
            result = result.filter(
                (f) => new Date(f.invoice_date) <= new Date(invFilters.to_date)
            );
        if (invFilters.amount_min)
            result = result.filter(
                (f) => f.total_amount >= parseFloat(invFilters.amount_min)
            );
        if (invFilters.amount_max)
            result = result.filter(
                (f) => f.total_amount <= parseFloat(invFilters.amount_max)
            );
        return result;
    }, [invFiles, invFilters]);

    useEffect(() => {
        setInvFiltered(filteredAndSortedInvoices);
        setInvPage(1);
    }, [filteredAndSortedInvoices]);

    const downloadInvoicesCSV = useCallback(() => {
        const headers = [
            'ID',
            'Invoice Number',
            'Vendor',
            'Total Amount',
            'PO Number',
            'Invoice Date',
            'Created At',
            'Status',
        ];
        const rows = invFiltered.map((inv) => [
            inv.id,
            inv.invoice_number,
            inv.vendor,
            inv.total_amount,
            inv.po_number,
            inv.invoice_date,
            inv.created_at ? new Date(inv.created_at).toLocaleString('en-IN') : '',
            capitalizeStatus(inv.status),
        ]);

        let csvContent = headers.join(',') + '\n';
        rows.forEach((row) => {
            csvContent += row.map((e) => `"${e}"`).join(',') + '\n';
        });

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', 'invoices_report.csv');
        link.click();
        URL.revokeObjectURL(url);
    }, [invFiltered]);

    const clearAllInvFilters = () => {
        setInvFilters({
            from_date: '',
            to_date: '',
            vendor: '',
            status: '',
            amount_min: '',
            amount_max: '',
        });
        setInvColumnFilters({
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

    const hasActiveInvFilters = useMemo(
        () =>
            Object.values(invFilters).some((v) => v) ||
            Object.values(invColumnFilters).some((v) => v),
        [invFilters, invColumnFilters]
    );

    const docSourceCounts = useMemo(() => {
        return docDocuments.reduce((acc, doc) => {
            acc[doc.source] = (acc[doc.source] || 0) + 1;
            return acc;
        }, {});
    }, [docDocuments]);

    const docStatusCounts = useMemo(() => {
        return docDocuments.reduce((acc, doc) => {
            acc[doc.status] = (acc[doc.status] || 0) + 1;
            return acc;
        }, {});
    }, [docDocuments]);

    const invStatusCounts = useMemo(() => {
        return invFiles.reduce((acc, inv) => {
            acc[inv.status] = (acc[inv.status] || 0) + 1;
            return acc;
        }, {});
    }, [invFiles]);

    const invoiceColumns = useMemo(() => [
        {
            key: 'id',
            header: <><Hash size={14} /> ID</>,
            sortable: true,
            filterable: true,
            filterType: 'text',
            width: '100px',
        },
        {
            key: 'created_at',
            header: <><Clock size={14} /> Created On</>,
            sortable: true,
            filterable: true,
            filterType: 'date',
            render: (item) => item.created_at ? new Date(item.created_at).toLocaleString('en-IN') : '—',
        },
        {
            key: 'file_name',
            header: <><FileText size={14} /> File Name</>,
            sortable: true,
            filterable: true,
            filterType: 'text',
        },
        {
            key: 'vendor',
            header: <><User size={14} /> Vendor</>,
            sortable: true,
            filterable: true,
            filterType: 'text',
        },
        {
            key: 'progress',
            header: 'Progress',
            sortable: false,
            filterable: false,
            render: (item) => getStatusDots(item.status),
        },
        {
            key: 'status',
            header: <><span className="status-dot-label"></span> Status</>,
            sortable: true,
            filterable: true,
            filterType: 'select',
            filterOptions: () => getUniqueValues(invFiles, 'status'),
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
            key: 'actions',
            header: 'Actions',
            sortable: false,
            filterable: false,
            render: (item) => (
                <td className="action-buttons">
                    <button
                        className="icon-action-btn view-btn"
                        onClick={(e) => { e.stopPropagation(); navigate(`/editor/${item.id}`); }}
                        title="View Invoice"
                    >
                        <Eye size={18} />
                    </button>
                    <button
                        className="icon-action-btn download-btn"
                        onClick={(e) => { e.stopPropagation(); downloadFile(item.filePath, item.file_name, item.mimeType); }}
                        title="Download Invoice"
                    >
                        <Download size={18} />
                    </button>
                </td>
            ),
            width: '120px',
        },
    ], [invFiles, getUniqueValues, downloadFile, navigate, getStatusDots]);


    if (!user || loadingDocs || loadingInvoices) {
        return (
            <div className="loading-state-container">
                <Loader2 className="animate-spin" size={36} />
                <p>Loading reports...</p>
            </div>
        );
    }

    if (!hasViewPermission) {
        return (
            <div className="permission-denied-container">
                <Lock size={48} className="permission-denied-icon" />
                <h2 className="permission-denied-title">Permission Denied</h2>
                <p className="permission-denied-message">
                    You do not have access to this page. Please contact your administrator if you believe this is an error.
                </p>
            </div>
        );
    }

    return (
        <div className="reports-page">
            <div className="queue-header">Reports</div>
            <div className="summary-cards-container">
                <div className="summary-card">
                    <div
                        className="card-icon-background"
                        style={{ backgroundColor: 'rgba(79, 70, 229, 0.1)' }}
                    >
                        <Archive
                            size={32}
                            className="card-icon"
                            style={{ color: '#4F46E5' }}
                        />
                    </div>
                    <div className="card-content">
                        <span className="card-title">Total Documents</span>
                        <span className="card-value">
                            {docDocuments.length}
                        </span>
                    </div>
                </div>
                <div className="summary-card">
                    <div
                        className="card-icon-background"
                        style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)' }}
                    >
                        <FileInput
                            size={32}
                            className="card-icon"
                            style={{ color: '#10B981' }}
                        />
                    </div>
                    <div className="card-content">
                        <span className="card-title">Total Invoices</span>
                        <span className="card-value">
                            {invFiles.length}
                        </span>
                    </div>
                </div>
            </div>

            <div className="detailed-summary-container">
                <div className="summary-section">
                    <h4 className="summary-section-title">
                        <Layers size={18} /> Document Sources
                    </h4>
                    <div className="summary-items-grid">
                        {Object.keys(docSourceCounts).length > 0 ? (
                            Object.entries(docSourceCounts).map(([source, count]) => (
                                <div key={source} className="summary-item">
                                    <span className="item-label">{capitalizeStatus(source)}:</span>
                                    <span className="item-value">{count}</span>
                                </div>
                            ))
                        ) : (
                            <div className="empty-state-small">No sources found.</div>
                        )}
                    </div>
                </div>

                <div className="summary-section">
                    <h4 className="summary-section-title">
                        <CheckCircle size={18} /> Document Statuses
                    </h4>
                    <div className="summary-items-grid">
                        {Object.keys(docStatusCounts).length > 0 ? (
                            Object.entries(docStatusCounts).map(([status, count]) => (
                                <div key={status} className="summary-item">
                                    <span
                                        className="item-label"
                                        style={{ color: statusColor(status) }}
                                    >
                                        <span
                                            className="status-dot"
                                            style={{ backgroundColor: statusColor(status) }}
                                        ></span>
                                        {capitalizeStatus(status)}:
                                    </span>
                                    <span className="item-value">{count}</span>
                                </div>
                            ))
                        ) : (
                            <div className="empty-state-small">No statuses found.</div>
                        )}
                    </div>
                </div>
            </div>

            <div className="tab-navigation">
                <button
                    className={classNames('tab-button', {
                        active: activeTab === 'documents',
                    })}
                    onClick={() => setActiveTab('documents')}
                >
                    All Documents
                    <span className="status-count">{docFiltered.length}</span>
                </button>
                <button
                    className={classNames('tab-button', {
                        active: activeTab === 'invoices',
                    })}
                    onClick={() => setActiveTab('invoices')}
                >
                    Invoice Queue
                    <span className="status-count">{invFiltered.length}</span>
                </button>
            </div>
            <div className="tab-content">
                {activeTab === 'documents' && (
                    <>
                        <div className="queue-header-controls">
                            <span>All Documents ({docFiltered.length} items)</span>
                            <div className="actions-group">
                                <button
                                    className="filter-toggle-btn"
                                    onClick={() => setDocShowAdvancedFilter(true)}
                                >
                                    <Filter size={18} /> Advanced Filter{' '}
                                    <ChevronDown
                                        size={16}
                                        style={{
                                            transform: docShowAdvancedFilter
                                                ? 'rotate(180deg)'
                                                : 'rotate(0deg)',
                                        }}
                                    />
                                </button>
                                <button
                                    className="download-csv-btn"
                                    onClick={downloadDocumentsCSV}
                                    disabled={docFiltered.length === 0}
                                >
                                    <FileDown size={18} /> Download CSV
                                </button>
                            </div>
                        </div>
                        {docShowAdvancedFilter && (
                            <div className={"modal-overlay"} onClick={() => setDocShowAdvancedFilter(false)}>
                                <div className="advanced-filter-panel" onClick={(e) => e.stopPropagation()}>
                                    <div className="advanced-filter-header">
                                        <h3>
                                            <ListFilter size={20} /> Advanced Filters
                                        </h3>
                                        <button
                                            className="close-btn"
                                            onClick={() => setDocShowAdvancedFilter(false)}
                                        >
                                            <X size={18} />
                                        </button>
                                    </div>
                                    <div className="advanced-filters-grid">
                                        <div className="filter-group">
                                            <label>
                                                <FileText size={14} /> Document Type
                                            </label>
                                            <select
                                                value={docFilters.type}
                                                onChange={(e) =>
                                                    setDocFilters((prev) => ({
                                                        ...prev,
                                                        type: e.target.value,
                                                    }))
                                                }
                                            >
                                                <option value="">All Types</option>
                                                {getUniqueValues(docDocuments, 'type').map((v) => (
                                                    <option key={v} value={v}>
                                                        {v}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="filter-group">
                                            <label>
                                                <User size={14} /> Source
                                            </label>
                                            <select
                                                value={docFilters.source}
                                                onChange={(e) =>
                                                    setDocFilters((prev) => ({
                                                        ...prev,
                                                        source: e.target.value,
                                                    }))
                                                }
                                            >
                                                <option value="">All Sources</option>
                                                {getUniqueValues(docDocuments, 'source').map((v) => (
                                                    <option key={v} value={v}>
                                                        {v}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="filter-group">
                                            <label>
                                                <span className="status-dot-label"></span> Status
                                            </label>
                                            <select
                                                value={docFilters.status}
                                                onChange={(e) =>
                                                    setDocFilters((prev) => ({
                                                        ...prev,
                                                        status: e.target.value,
                                                    }))
                                                }
                                            >
                                                <option value="">All Statuses</option>
                                                {getUniqueValues(docDocuments, 'status').map((v) => (
                                                    <option key={v} value={v}>
                                                        {capitalizeStatus(v)}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="filter-group">
                                            <label>
                                                <User size={14} /> Vendor
                                            </label>
                                            <input
                                                type="text"
                                                placeholder="Search vendor..."
                                                value={docFilters.vendor}
                                                onChange={(e) =>
                                                    setDocFilters((prev) => ({
                                                        ...prev,
                                                        vendor: e.target.value,
                                                    }))
                                                }
                                            />
                                        </div>
                                        <div className="filter-group">
                                            <label>
                                                <Calendar size={14} /> Date From
                                            </label>
                                            <input
                                                type="date"
                                                value={docFilters.from_date}
                                                onChange={(e) =>
                                                    setDocFilters((prev) => ({
                                                        ...prev,
                                                        from_date: e.target.value,
                                                    }))
                                                }
                                            />
                                        </div>
                                        <div className="filter-group">
                                            <label>
                                                <Calendar size={14} /> Date To
                                            </label>
                                            <input
                                                type="date"
                                                value={docFilters.to_date}
                                                onChange={(e) =>
                                                    setDocFilters((prev) => ({
                                                        ...prev,
                                                        to_date: e.target.value,
                                                    }))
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
                                                value={docFilters.amount_min}
                                                onChange={(e) =>
                                                    setDocFilters((prev) => ({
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
                                                value={docFilters.amount_max}
                                                onChange={(e) =>
                                                    setDocFilters((prev) => ({
                                                        ...prev,
                                                        amount_max: e.target.value,
                                                    }))
                                                }
                                            />
                                        </div>
                                    </div>
                                    <div className="advanced-filter-actions">
                                        <button className="clear-btn" onClick={clearAllDocFilters}>
                                            Clear All Filters
                                        </button>
                                        <button
                                            className="apply-btn"
                                            onClick={() => setDocShowAdvancedFilter(false)}
                                        >
                                            Apply Filters
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                        {hasActiveDocFilters && (
                            <div className="active-filters">
                                <span className="active-filters-label">Active Filters:</span>
                                <div className="filter-tags">
                                    {Object.entries({ ...docFilters, ...docColumnFilters }).map(
                                        ([key, value]) =>
                                            value && (
                                                <span key={key} className="filter-tag">
                                                    {capitalizeStatus(key.replace(/_/g, ' '))}:{' '}
                                                    {capitalizeStatus(value)}{' '}
                                                    <button
                                                        onClick={() => {
                                                            if (key in docFilters)
                                                                setDocFilters((p) => ({ ...p, [key]: '' }));
                                                            else
                                                                setDocColumnFilters((p) => ({
                                                                    ...p,
                                                                    [key]: '',
                                                                }));
                                                        }}
                                                    >
                                                        <X size={12} />
                                                    </button>
                                                </span>
                                            )
                                    )}
                                    <button
                                        className="clear-all-tag"
                                        onClick={clearAllDocFilters}
                                    >
                                        Clear All <X size={14} />
                                    </button>
                                </div>
                            </div>
                        )}
                        {loadingDocs ? (
                            <div className="loading-state-container">
                                <Loader2 className="animate-spin" size={36} /> Loading documents...
                            </div>
                        ) : (
                            <TableComponent
                                data={filteredAndSortedDocuments}
                                columns={documentColumns}
                                columnFilters={docColumnFilters}
                                setColumnFilters={setDocColumnFilters}
                                sortField={docSortField}
                                setSortField={setDocSortField}
                                sortAsc={docSortAsc}
                                setDocSortAsc={setDocSortAsc}
                                page={docPage}
                                setPage={setDocPage}
                                onRowClick={(item) => openViewer(item.filePath, item.mimeType)}
                                emptyMessage="No documents found with the current filters."
                            />
                        )}
                    </>
                )}

                {activeTab === 'invoices' && (
                    <>
                        <div className="queue-header-controls">
                            <span>Invoice Queue ({invFiltered.length} items)</span>
                            <div className="actions-group">
                                <button
                                    className="filter-toggle-btn"
                                    onClick={() => setInvShowAdvancedFilter(true)}
                                >
                                    <Filter size={18} /> Advanced Filter{' '}
                                    <ChevronDown
                                        size={16}
                                        style={{
                                            transform: invShowAdvancedFilter
                                                ? 'rotate(180deg)'
                                                : 'rotate(0deg)',
                                        }}
                                    />
                                </button>
                                <button
                                    className="download-csv-btn"
                                    onClick={downloadInvoicesCSV}
                                    disabled={invFiltered.length === 0}
                                >
                                    <FileDown size={18} /> Download CSV
                                </button>
                            </div>
                        </div>
                        {invShowAdvancedFilter && (
                            <div className={"modal-overlay"} onClick={() => setInvShowAdvancedFilter(false)}>
                                <div className="advanced-filter-panel" onClick={(e) => e.stopPropagation()}>
                                    <div className="advanced-filter-header">
                                        <h3>
                                            <ListFilter size={20} /> Advanced Filters
                                        </h3>
                                        <button
                                            className="close-btn"
                                            onClick={() => setInvShowAdvancedFilter(false)}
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
                                                value={invFilters.from_date}
                                                onChange={(e) =>
                                                    setInvFilters((prev) => ({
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
                                                value={invFilters.to_date}
                                                onChange={(e) =>
                                                    setInvFilters((prev) => ({ ...prev, to_date: e.target.value }))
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
                                                value={invFilters.vendor}
                                                onChange={(e) =>
                                                    setInvFilters((prev) => ({ ...prev, vendor: e.target.value }))
                                                }
                                            />
                                        </div>
                                        <div className="filter-group">
                                            <label>
                                                <span className="status-dot-label"></span> Status
                                            </label>
                                            <select
                                                value={invFilters.status}
                                                onChange={(e) =>
                                                    setInvFilters((prev) => ({ ...prev, status: e.target.value }))
                                                }
                                            >
                                                <option value="">All Statuses</option>
                                                {getUniqueValues(invFiles, 'status').map((v) => (
                                                    <option key={v} value={v}>
                                                        {capitalizeStatus(v)}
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
                                                value={invFilters.amount_min}
                                                onChange={(e) =>
                                                    setInvFilters((prev) => ({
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
                                                value={invFilters.amount_max}
                                                onChange={(e) =>
                                                    setInvFilters((prev) => ({
                                                        ...prev,
                                                        amount_max: e.target.value,
                                                    }))
                                                }
                                            />
                                        </div>
                                    </div>
                                    <div className="advanced-filter-actions">
                                        <button className="clear-btn" onClick={clearAllInvFilters}>
                                            Clear All Filters
                                        </button>
                                        <button
                                            className="apply-btn"
                                            onClick={() => setInvShowAdvancedFilter(false)}
                                        >
                                            Apply Filters
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                        {hasActiveInvFilters && (
                            <div className="active-filters">
                                <span className="active-filters-label">Active Filters:</span>
                                <div className="filter-tags">
                                    {Object.entries({ ...invFilters, ...invColumnFilters }).map(
                                        ([key, value]) =>
                                            value && (
                                                <span key={key} className="filter-tag">
                                                    {capitalizeStatus(key.replace(/_/g, ' '))}:{' '}
                                                    {capitalizeStatus(value)}{' '}
                                                    <button
                                                        onClick={() => {
                                                            if (key in invFilters)
                                                                setInvFilters((p) => ({ ...p, [key]: '' }));
                                                            else
                                                                setInvColumnFilters((p) => ({
                                                                    ...p,
                                                                    [key]: '',
                                                                }));
                                                        }}
                                                    >
                                                        <X size={12} />
                                                    </button>
                                                </span>
                                            )
                                    )}
                                    <button
                                        className="clear-all-tag"
                                        onClick={clearAllInvFilters}
                                    >
                                        Clear All <X size={14} />
                                    </button>
                                </div>
                            </div>
                        )}
                        {loadingInvoices ? (
                            <div className="loading-state-container">
                                <Loader2 className="animate-spin" size={36} /> Loading invoices...
                            </div>
                        ) : (
                            <TableComponent
                                data={filteredAndSortedInvoices}
                                columns={invoiceColumns}
                                columnFilters={invColumnFilters}
                                setColumnFilters={setInvColumnFilters}
                                sortField={invSortField}
                                setSortField={setInvSortField}
                                sortAsc={invSortAsc}
                                setSortAsc={setInvSortAsc}
                                page={invPage}
                                setPage={setInvPage}
                                onRowClick={(item) => navigate(`/editor/${item.id}`)}
                                emptyMessage="No invoices found with the current filters."
                            />
                        )}
                    </>
                )}
            </div>
            <ViewDocumentModal
                isOpen={docModalOpen}
                onRequestClose={() => {
                    setDocModalOpen(false);
                    if (docUrl && docUrl.startsWith('blob:')) {
                        URL.revokeObjectURL(docUrl);
                        setDocUrl('');
                    }
                }}
                fileUrl={docUrl}
                mimeType={docMimeType}
            />
        </div>
    );
};

export default Reports;