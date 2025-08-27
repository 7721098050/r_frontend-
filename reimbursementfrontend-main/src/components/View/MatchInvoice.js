import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ViewDocumentModal from '../View/ViewDocumentModal';
import { canUserView, canUserEdit } from '../../permissions'; // Import permission helpers
import '../styles/matchinvoice.css';
import {
    FaFileInvoice,
    FaBoxOpen,
    FaCheckCircle,
    FaTimesCircle,
} from 'react-icons/fa';
import { Lock } from 'lucide-react';
import { encryptId, decryptId } from '../../utils/cryptoUtils'; // Import crypto utils
import { useSelector } from 'react-redux'; // Import useSelector
import axios from 'axios';

// Define ActionCell outside the MatchInvoice component and wrap with React.memo
// This component should only re-render if its specific props change.
const ActionCell = React.memo(
    ({
        isMatch,
        currentRejectionComment, // Pass only the relevant comment
        onCommentChange, // Pass a specific handler for this field's comment
        isRejected, // Indicate if this specific field is rejected
        onReject, // Handler for rejecting this field
        onAccept, // Handler for accepting this field
        canEdit, // New prop for edit permission
    }) => {
        const MAX_CHARS = 200; // Define max characters for consistency

        // Calculate current character length
        const charCount = (currentRejectionComment || '').length;

        // Determine if max characters are reached
        const isMaxReached = charCount >= MAX_CHARS;

        if (isMatch) {
            return (
                <span className="accepted">
                    <FaCheckCircle /> Accepted
                </span>
            );
        }

        if (isRejected) {
            return (
                <>
                    <div className="action-buttons-inline">
                        <button className="approve" onClick={onAccept} disabled={!canEdit}>
                            Accept
                        </button>
                    </div>
                    <textarea
                        className="reason-box"
                        placeholder="Reason for rejection..."
                        value={currentRejectionComment || ''}
                        onChange={(e) => onCommentChange(e.target.value)}
                        maxLength={MAX_CHARS} // Use the constant here
                        disabled={!canEdit}
                    />
                    <div
                        className={`char-count-message ${isMaxReached ? 'limit-reached' : ''}`}
                    >
                        {isMaxReached
                            ? `Max characters entered (${charCount}/${MAX_CHARS})`
                            : `${charCount}/${MAX_CHARS} characters`}
                    </div>
                </>
            );
        }

        return (
            <div className="action-buttons-inline">
                <button className="approve" onClick={onAccept} disabled={!canEdit}>
                    Accept
                </button>
                <button className="reject" onClick={onReject} disabled={!canEdit}>
                    Reject
                </button>
            </div>
        );
    }
);

const MatchInvoice = () => {
    const { invoiceId: encryptedInvoiceId } = useParams();
    const invoiceId = useMemo(() => decryptId(encryptedInvoiceId), [encryptedInvoiceId]);
    const navigate = useNavigate();
    const [isModalOpen, setModalOpen] = useState(false);
    const [docUrl, setDocUrl] = useState('');
    const [docMimeType, setDocMimeType] = useState(''); // State to store mime type
    const [matchData, setMatchData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [editedInvoice, setEditedInvoice] = useState({});
    const [editedPO, setEditedPO] = useState({});
    const [editedGRN, setEditedGRN] = useState({});

    // Get user and token from Redux store
    const user = useSelector(state => state.auth.user);
    const token = user?.token;

    const [openSections, setOpenSections] = useState({});
    const [rejections, setRejections] = useState({});
    const [rejectionComments, setRejectionComments] = useState({});

    // Permissions derived from Redux user state
    const hasViewPermission = user ? canUserView(user.role, '/reconcile_queue/:invoiceId') : false;
    const hasEditPermission = user ? canUserEdit(user.role, 'recon_approve_reject') : false;

    const toggleSection = (sectionName) => {
        setOpenSections((prev) => ({
            ...prev,
            [sectionName]: !prev[sectionName],
        }));
    };

    useEffect(() => {
        const fetchReconciliationData = async () => {
            if (!user || !hasViewPermission || !invoiceId || !token) {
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

                const reconcileResponse = await axios.get(
                    `/api/v1/tables/ap_reconcile?invoice_id=${invoiceId}`, config
                );
                const apiResponse = reconcileResponse.data;

                if (
                    apiResponse &&
                    apiResponse.length > 0 &&
                    apiResponse[0].reconciled_data
                ) {
                    const data = apiResponse[0].reconciled_data.value;
                    const matchResult =
                        typeof data === 'string' ? JSON.parse(data) : data;
                    setMatchData(matchResult);

                    const actualSections = Object.keys(matchResult).filter(
                        (key) => key !== 'invoiceId'
                    );
                    if (actualSections.length > 0) {
                        const initialOpenSections = {
                            [actualSections[0]]: true,
                        };
                        if (actualSections.includes('Line Items')) {
                            initialOpenSections['Line Items'] = true;
                        }
                        setOpenSections(initialOpenSections);
                    }
                } else {
                    console.warn(
                        `No reconciliation data found for invoice_id: ${invoiceId}`
                    );
                    setMatchData(null);
                }

                const docPromises = [];
                const poId = apiResponse[0]?.po_id;
                const grnId = apiResponse[0]?.grn_id;
                const docIds = {
                    invoice: invoiceId,
                    po: poId,
                    grn: grnId,
                };

                for (const [docType, id] of Object.entries(docIds)) {
                    if (id) {
                        docPromises.push(
                            axios.get(`/api/v1/tables/ap_documents?doc_id=${id}`, config)
                                .then((res) => {
                                    if (res.status !== 200) {
                                        console.warn(
                                            `Failed to fetch document for ${docType} with ID ${id}: ${res.status}`
                                        );
                                        return null;
                                    }
                                    return res.data;
                                })
                                .then((docData) => {
                                    if (docData && docData.length > 0) {
                                        return { type: docType, data: docData[0] };
                                    }
                                    return null;
                                })
                                .catch((err) => {
                                    console.error(
                                        `Error fetching document for ${docType} with ID ${id}:`,
                                        err
                                    );
                                    return null;
                                })
                        );
                    }
                }

                const fetchedDocs = await Promise.all(docPromises);
                fetchedDocs.forEach((doc) => {
                    if (doc) {
                        if (doc.type === 'invoice') setEditedInvoice(doc.data);
                        if (doc.type === 'po') setEditedPO(doc.data);
                        if (doc.type === 'grn') setEditedGRN(doc.data);
                    }
                });
            } catch (err) {
                console.error(
                    '❌ Error fetching reconciliation or document data:',
                    err
                );
                setMatchData(null);
            } finally {
                setLoading(false);
            }
        };

        if (user && hasViewPermission) {
            fetchReconciliationData();
        }
    }, [invoiceId, user, hasViewPermission, token]);

    const handleRejectionComment = useCallback((fieldKey, value) => {
        setRejectionComments((prev) => ({
            ...prev,
            [fieldKey]: value,
        }));
    }, []);

    const handleRejectField = useCallback((fieldKey) => {
        setRejections((prev) => ({ ...prev, [fieldKey]: true }));
        setRejectionComments((prev) => ({ ...prev, [fieldKey]: '' }));
    }, []);

    const handleAcceptField = useCallback((fieldKey) => {
        setRejections((prev) => {
            const newState = { ...prev };
            delete newState[fieldKey];
            return newState;
        });
        setRejectionComments((prev) => {
            const newState = { ...prev };
            delete newState[fieldKey];
            return newState;
        });
    }, []);

    const openViewer = useCallback(async (relativePath, mimeType) => {
        if (!relativePath || !token) {
            setDocUrl('not-found');
            setDocMimeType('');
            setModalOpen(true);
            return;
        }

        try {
            const fullUrl = `/api/${relativePath.replace(/^\/+/, '')}`;
            console.log('Fetching file for viewer:', fullUrl);

            const response = await axios.get(fullUrl, {
                headers: {
                    Authorization: `Bearer ${token}`
                },
                responseType: 'blob'
            });

            if (response.status !== 200) {
                throw new Error(`Failed to fetch file: ${response.statusText}`);
            }
            const blob = response.data;
            const url = URL.createObjectURL(blob);

            setDocUrl(url);
            setDocMimeType(mimeType);
            setModalOpen(true);
        } catch (error) {
            console.error('Error fetching document for viewer:', error);
            setDocUrl('not-found'); // Indicate failure
            setDocMimeType('');
            setModalOpen(true);
        }
    }, [token]);

    useEffect(() => {
        return () => {
            if (docUrl && docUrl.startsWith('blob:')) {
                URL.revokeObjectURL(docUrl);
                console.log('Revoked object URL:', docUrl);
            }
        };
    }, [docUrl]);

    const renderSection = (title, data, type) => {
        const filePath = data?.file_path; // Assuming 'file_path' is the key for the path
        const mimeType = data?.mime_type; // Assuming 'mime_type' is the key for the mime type

        return (
            <div className="card">
                <div className="card-header">
                    <h4>{title}</h4>
                    <button
                        className="view-doc"
                        onClick={() => openViewer(filePath, mimeType)}
                    >
                        View Document
                    </button>
                </div>
            </div>
        );
    };

    const docs = [
        { title: 'Vendor Invoice', data: editedInvoice, type: 'invoice' },
        { title: 'Purchase Order', data: editedPO, type: 'po' },
        { title: 'Goods Receipt Note', data: editedGRN, type: 'grn' },
    ];

    const handleMatchApprove = async () => {
        console.log('Approving with current state:', {
            invoiceId: matchData.invoiceId,
            status: 'reconciled',
            rejectionComments: rejectionComments,
            result: matchData,
        });

        try {
            const config = {
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                }
            };
            const response = await axios.post(
                `http://localhost:5000/api/reconcile/${invoiceId}`,
                {
                    approved: true,
                    reason: JSON.stringify(rejectionComments),
                    result: matchData,
                },
                config
            );

            const result = response.data;
            if (result.success) {
                console.log('✅ Invoice Approved (and reconciled)!');
                navigate('/invoice');
            } else {
                console.error(`❌ Approval failed: ${result.error || 'Unknown error'}`);
            }
        } catch (error) {
            console.error('❌ Approval failed:', error);
        }
    };

    if (!user || loading || !invoiceId) return <p className="loading">Loading match data...</p>;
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
    if (!matchData || Object.keys(matchData).length === 0)
        return (
            <p className="loading">
                No match data found for invoice ID: {invoiceId}.
            </p>
        );

    const calculateMatchStats = (fields) => {
        let match = 0,
            partialMatch = 0,
            mismatch = 0,
            missing = 0;
        Object.values(fields).forEach((fieldData) => {
            if (
                typeof fieldData === 'object' &&
                fieldData !== null &&
                'Status' in fieldData
            ) {
                switch (fieldData.Status) {
                    case 'Matched':
                        match++;
                        break;
                    case 'PartiallyMatch':
                        partialMatch++;
                        break;
                    case 'NotMatch':
                        mismatch++;
                        break;
                    case 'Missing':
                        missing++;
                        break;
                    default:
                        break;
                }
            } else if (typeof fieldData === 'object' && fieldData !== null) {
                const nestedStats = calculateMatchStats(fieldData);
                match += nestedStats.match;
                partialMatch += nestedStats.partialMatch;
                mismatch += nestedStats.mismatch;
                missing += nestedStats.missing;
            }
        });
        return { match, partialMatch, mismatch, missing };
    };

    const allSectionKeys = Object.keys(matchData).filter(
        (key) => key !== 'invoiceId'
    );

    return (
        <div className="match-page">
            <h2 style={{ textAlign: 'center' }}>
                3-Way Invoice Match
                {/* 3-Way Invoice Match - Invoice ID: {invoiceId} */}
            </h2>

            <div className="match-grid">
                {docs.map((doc) => renderSection(doc.title, doc.data, doc.type))}
            </div>

            <div className="comparison-table-container">
                <div className="comparison-table-scroll">
                    {allSectionKeys.map((sectionName, sIdx) => {
                        const sectionData = matchData[sectionName];
                        if (!sectionData || Object.keys(sectionData).length === 0)
                            return null;

                        const isOpen = !!openSections[sectionName];

                        if (sectionName === 'Line Items') {
                            let totalMatch = 0,
                                totalMismatch = 0,
                                totalPartial = 0,
                                totalMissing = 0;
                            Object.values(sectionData).forEach((itemGroup) => {
                                const stats = calculateMatchStats(itemGroup);
                                totalMatch += stats.match;
                                totalMismatch += stats.mismatch;
                                totalPartial += stats.partialMatch;
                                totalMissing += stats.missing;
                            });

                            return (
                                <div className="section-wrapper" key={`section-itemized`}>
                                    <h3
                                        className="section-title"
                                        onClick={() => toggleSection(sectionName)}
                                    >
                                        <div className="section-title-left">
                                            <span
                                                className={`accordion-icon ${isOpen ? 'open' : ''}`}
                                            ></span>
                                            {sectionName}
                                        </div>
                                        <span className="match-count">
                                            <FaCheckCircle className="icon match-icon" />
                                            Match {totalMatch} |
                                            <FaTimesCircle className="icon mismatch-icon" />
                                            Mismatch {totalMismatch} |
                                            <span style={{ color: '#f59e0b' }}>
                                                <FaBoxOpen className="icon" />
                                                Partial Match {totalPartial}
                                            </span>{' '}
                                            |
                                            <span style={{ color: '#6b7280' }}>
                                                <FaFileInvoice className="icon" />
                                                Missing {totalMissing}
                                            </span>
                                        </span>
                                    </h3>
                                    <div
                                        className={`collapsible-content ${isOpen ? 'open' : ''}`}
                                    >
                                        <table className="compare-table itemized-table">
                                            <thead>
                                                <tr>
                                                    <th>Sr No</th>
                                                    <th>Field</th>
                                                    <th>Invoice</th>
                                                    <th>PO</th>
                                                    <th>GRN</th>
                                                    <th>Match Status</th>
                                                    <th>Comment</th>
                                                    <th>Action</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {Object.entries(sectionData).flatMap(
                                                    ([srNo, fields]) => {
                                                        const fieldEntries = Object.entries(fields);
                                                        return fieldEntries.map(
                                                            ([fieldName, fieldData], index) => {
                                                                const fullFieldKey = `${srNo}-${fieldName}`;
                                                                const isMatched =
                                                                    fieldData.Status === 'Matched';
                                                                let rowClass = '';
                                                                if (fieldName === 'Matched_At_Row')
                                                                    rowClass = 'metadata-row';
                                                                else if (isMatched) rowClass = 'row-match';
                                                                else rowClass = 'row-mismatch';

                                                                return (
                                                                    <tr key={fullFieldKey} className={rowClass}>
                                                                        {index === 0 && (
                                                                            <td rowSpan={fieldEntries.length}>
                                                                                {srNo.replace(/_/g, ' ')}
                                                                            </td>
                                                                        )}
                                                                        <td>{fieldName.replace(/_/g, ' ')}</td>
                                                                        <td>{fieldData.Invoice_Value ?? '-'}</td>
                                                                        <td>{fieldData.PO_Value ?? '-'}</td>
                                                                        <td>{fieldData.GRN_Value ?? '-'}</td>
                                                                        <td
                                                                            className={`match-col ${isMatched ? 'match-yes' : 'match-no'}`}
                                                                        >
                                                                            {fieldData.Status}
                                                                        </td>
                                                                        <td>{fieldData.Comment ?? '-'}</td>
                                                                        <td className="action-cell">
                                                                            <ActionCell
                                                                                fieldKey={fullFieldKey}
                                                                                isMatch={isMatched}
                                                                                isRejected={
                                                                                    rejections[fullFieldKey] !== undefined
                                                                                }
                                                                                currentRejectionComment={
                                                                                    rejectionComments[fullFieldKey]
                                                                                }
                                                                                onCommentChange={(value) =>
                                                                                    handleRejectionComment(
                                                                                        fullFieldKey,
                                                                                        value
                                                                                    )
                                                                                }
                                                                                onReject={() =>
                                                                                    handleRejectField(fullFieldKey)
                                                                                }
                                                                                onAccept={() =>
                                                                                    handleAcceptField(fullFieldKey)
                                                                                }
                                                                                canEdit={hasEditPermission}
                                                                            />
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            }
                                                        );
                                                    }
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            );
                        }

                        const { match, partialMatch, mismatch, missing } =
                            calculateMatchStats(sectionData);
                        return (
                            <div className="section-wrapper" key={`section-${sIdx}`}>
                                <h3
                                    className="section-title"
                                    onClick={() => toggleSection(sectionName)}
                                >
                                    <div className="section-title-left">
                                        <span
                                            className={`accordion-icon ${isOpen ? 'open' : ''}`}
                                        ></span>
                                        {sectionName.replace(/_/g, ' ')}
                                    </div>
                                    <span className="match-count">
                                        <FaCheckCircle className="icon match-icon" />
                                        Match {match} |
                                        <FaTimesCircle className="icon mismatch-icon" />
                                        Mismatch {mismatch} |
                                        <span style={{ color: '#f59e0b' }}>
                                            <FaBoxOpen className="icon" />
                                            Partial Match {partialMatch}
                                        </span>{' '}
                                        |
                                        <span style={{ color: '#6b7280' }}>
                                            <FaFileInvoice className="icon" />
                                            Missing {missing}
                                        </span>
                                    </span>
                                </h3>
                                <div className={`collapsible-content ${isOpen ? 'open' : ''}`}>
                                    <table className="compare-table">
                                        <thead>
                                            <tr>
                                                <th>Field</th>
                                                <th>Invoice</th>
                                                <th>PO</th>
                                                <th>GRN</th>
                                                <th>Status</th>
                                                <th>Comment</th>
                                                <th>Action</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {Object.entries(sectionData).map(
                                                ([fieldName, fieldData]) => {
                                                    const fullFieldKey = `${sectionName}-${fieldName}`;
                                                    const isMatched = fieldData.Status === 'Matched';
                                                    return (
                                                        <tr
                                                            key={fullFieldKey}
                                                            className={
                                                                isMatched ? 'row-match' : 'row-mismatch'
                                                            }
                                                        >
                                                            <td>
                                                                <div className="cell-title">
                                                                    {fieldName.replace(/_/g, ' ')}
                                                                </div>
                                                                <div className="cell-subtitle">
                                                                    {fieldData.Description}
                                                                </div>
                                                            </td>
                                                            <td>{fieldData.Invoice_Value ?? '-'}</td>
                                                            <td>{fieldData.PO_Value ?? '-'}</td>
                                                            <td>{fieldData.GRN_Value ?? '-'}</td>
                                                            <td>{fieldData.Status}</td>
                                                            <td>{fieldData.Comment ?? '-'}</td>
                                                            <td className="action-cell">
                                                                <ActionCell
                                                                    fieldKey={fullFieldKey}
                                                                    isMatch={isMatched}
                                                                    isRejected={
                                                                        rejections[fullFieldKey] !== undefined
                                                                    }
                                                                    currentRejectionComment={
                                                                        rejectionComments[fullFieldKey]
                                                                    }
                                                                    onCommentChange={(value) =>
                                                                        handleRejectionComment(fullFieldKey, value)
                                                                    }
                                                                    onReject={() =>
                                                                        handleRejectField(fullFieldKey)
                                                                    }
                                                                    onAccept={() =>
                                                                        handleAcceptField(fullFieldKey)
                                                                    }
                                                                    canEdit={hasEditPermission}
                                                                />
                                                            </td>
                                                        </tr>
                                                    );
                                                }
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="action-buttons">
                <button className="reject" disabled={!hasEditPermission}>Save Draft</button>
                <button className="approve" onClick={handleMatchApprove} disabled={!hasEditPermission}>
                    Override & Approve
                </button>
                {/* Replaced alert with console.log for "Create Payable Invoice" */}
                <button
                    className="approve"
                    onClick={() => console.log('Creating Payable Invoice...')}
                    disabled={!hasEditPermission}
                >
                    Create Payable Invoice
                </button>
            </div>
            <ViewDocumentModal
                isOpen={isModalOpen}
                onRequestClose={() => {
                    setModalOpen(false);
                    // Manually revoke the object URL when the modal closes
                    if (docUrl && docUrl.startsWith('blob:')) {
                        URL.revokeObjectURL(docUrl);
                        setDocUrl(''); // Clear the docUrl after revoking
                        console.log('Revoked object URL on modal close:', docUrl);
                    }
                }}
                fileUrl={docUrl}
                mimeType={docMimeType} // Pass the mime type here
            />
        </div>
    );
};

export default MatchInvoice;