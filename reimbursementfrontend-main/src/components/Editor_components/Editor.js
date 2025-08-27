import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { X, ArrowLeft, GitCompare, ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useSelector } from 'react-redux';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';

import InvoiceFormUI from '../common/InvoiceFormUI';
import '../styles/Editor.css';
import { canUserEdit } from '../../permissions';
import { encryptId, decryptId } from '../../utils/cryptoUtils';

// Set up the PDF.js worker with a stable CDN link
pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;

// --- Normalization Helper ---
const normalizeKey = (key) => {
    if (typeof key !== 'string') return '';
    return key
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/-/g, ' ')
        .replace(/\b(no|num)\b/g, 'number')
        .replace(/\b(dt)\b/g, 'date')
        .replace(/\b(qty)\b/g, 'quantity')
        .replace(/\b(hrs)\b/g, 'hours')
        .replace(/[^a-z0-9]/g, '');
};

// --- Custom Parser for Non-Standard Line Item Strings ---
const parseCustomLineItemString = (lineItemString) => {
    if (!lineItemString || typeof lineItemString !== 'string') {
        return [];
    }
    let cleanedString = lineItemString.trim();
    if (cleanedString.startsWith('[') && cleanedString.endsWith(']')) {
        cleanedString = cleanedString.substring(1, cleanedString.length - 1);
    }
    const itemStrings = cleanedString.split(/},\s*{/);
    return itemStrings.map(itemStr => {
        const cleanItemStr = itemStr.replace(/[{}]/g, '').trim();
        const item = {};
        cleanItemStr.split(',').forEach(pair => {
            const parts = pair.split('=');
            if (parts.length === 2) {
                const key = parts[0].trim();
                let value = parts[1].trim();
                if (!isNaN(Number(value)) && value.trim() !== '') {
                    value = Number(value);
                }
                item[key] = value;
            }
        });
        return item;
    });
};

const Editor = () => {
    const { invoiceId: encryptedInvoiceId } = useParams();
    // invoiceId here is actually the doc_id from the URL
    const invoiceId = useMemo(() => decryptId(encryptedInvoiceId), [encryptedInvoiceId]);
    const navigate = useNavigate();
    const [formData, setFormData] = useState(null);
    const [fieldConfig, setFieldConfig] = useState([]);
    const [invoicePath, setInvoicePath] = useState('');
    const [loading, setLoading] = useState(true);
    const [errors, setErrors] = useState({});
    const [lineItemTableHeaders, setLineItemTableHeaders] = useState([]);
    const [lineItemColumnProperties, setLineItemColumnProperties] = useState({});
    const [fileUrl, setFileUrl] = useState(null);
    const [rejectionComment, setRejectionComment] = useState('');
    const [numPages, setNumPages] = useState(null);
    const [pageNumber, setPageNumber] = useState(1);
    const [pageScale, setPageScale] = useState(1.5);
    // FIX: New state to store the correct primary key for the ap_invoices table
    const [invoicePk, setInvoicePk] = useState(null);

    const user = useSelector(state => state.auth.user);
    const userRole = user?.role;
    const userToken = user?.token;
    const canEditInvoice = user ? canUserEdit(userRole, 'invoice_approve_reject') : false;

    const toTitleCase = useCallback((str) => {
        if (typeof str !== 'string' || !str) return '';
        return str
            .replace(/([A-Z])/g, ' $1')
            .replace(/^./, (char) => char.toUpperCase())
            .replace(/_/g, ' ');
    }, []);

    // A new helper function to format dates from various string formats to YYYY-MM-DD
    const formatDateValue = useCallback((value) => {
        if (typeof value !== 'string') return '';

        let cleanedValue = value.trim();

        // Check for YYYYMMDD (e.g., 20250531)
        const dateMatch1 = cleanedValue.match(/^(\d{4})(\d{2})(\d{2})$/);
        if (dateMatch1) {
            return `${dateMatch1[1]}-${dateMatch1[2]}-${dateMatch1[3]}`;
        }

        // Check for DDMMYYYY (e.g., 31052025)
        const dateMatch2 = cleanedValue.match(/^(\d{2})(\d{2})(\d{4})$/);
        if (dateMatch2) {
            return `${dateMatch2[3]}-${dateMatch2[2]}-${dateMatch2[1]}`;
        }

        // Check for YYYY-MM-DD (e.g., 2025-05-31)
        const dateMatch3 = cleanedValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (dateMatch3) {
            return value; // Already in the correct format
        }

        // Check for DD-MM-YYYY (e.g., 31-05-2025)
        const dateMatch4 = cleanedValue.match(/^(\d{2})-(\d{2})-(\d{4})$/);
        if (dateMatch4) {
            return `${dateMatch4[3]}-${dateMatch4[2]}-${dateMatch4[1]}`;
        }

        return '';
    }, []);

    const validateForm = useCallback((action = 'default') => {
        const newErrors = {};
        let isValid = true;

        const allGeneralFieldNames = new Set([
            ...fieldConfig.filter(f => !f.parent).map(f => f.field_name),
            ...Object.keys(formData || {}).filter(key => key !== 'lineItems')
        ]);

        allGeneralFieldNames.forEach((fieldName) => {
            if (fieldName === 'comments' && action !== 'reject') return;

            const value = formData[fieldName];
            const isEmpty = value === null || value === undefined || String(value).trim() === '';
            const fieldConfigItem = fieldConfig.find(f => f.field_name === fieldName);
            const fieldType = fieldConfigItem?.field_type || 'string';

            if (isEmpty) {
                newErrors[fieldName] = `${toTitleCase(fieldName)} is required.`;
                isValid = false;
            } else if (fieldType === 'number' && isNaN(Number(value))) {
                newErrors[fieldName] = `${toTitleCase(fieldName)} must be a number.`;
                isValid = false;
            } else if (fieldType === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
                newErrors[fieldName] = `${toTitleCase(fieldName)} must be a valid date (YYYY-MM-DD).`;
                isValid = false;
            } else {
                newErrors[fieldName] = '';
            }
        });

        if (action === 'reject' && (!rejectionComment || rejectionComment.trim() === '')) {
            newErrors.rejectionComment = 'Rejection reason is required.';
            isValid = false;
        } else {
            newErrors.rejectionComment = '';
        }

        if (formData.lineItems && Array.isArray(formData.lineItems)) {
            formData.lineItems.forEach((item, itemIndex) => {
                lineItemTableHeaders.forEach((headerKey) => {
                    const type = lineItemColumnProperties[headerKey]?.type || 'string';
                    const value = item[headerKey];
                    const isEmpty = value === null || value === undefined || String(value).trim() === '';
                    const fieldTitle = lineItemColumnProperties[headerKey]?.title || toTitleCase(headerKey);

                    if (isEmpty) {
                        if (!newErrors.lineItems) newErrors.lineItems = [];
                        if (!newErrors.lineItems[itemIndex]) newErrors.lineItems[itemIndex] = {};
                        newErrors.lineItems[itemIndex][headerKey] = `${fieldTitle} is required.`;
                        isValid = false;
                    } else if (type === 'number' && isNaN(Number(value))) {
                        if (!newErrors.lineItems) newErrors.lineItems = [];
                        if (!newErrors.lineItems[itemIndex]) newErrors.lineItems[itemIndex] = {};
                        newErrors.lineItems[itemIndex][headerKey] = `${fieldTitle} must be a number.`;
                        isValid = false;
                    } else {
                        if (!newErrors.lineItems) newErrors.lineItems = [];
                        if (!newErrors.lineItems[itemIndex]) newErrors.lineItems[itemIndex] = {};
                        newErrors.lineItems[itemIndex][headerKey] = '';
                    }
                });
            });
        }

        setErrors(newErrors);
        return isValid;
    }, [formData, fieldConfig, lineItemTableHeaders, lineItemColumnProperties, toTitleCase, rejectionComment]);

    useEffect(() => {
        const fetchData = async () => {
            if (!invoiceId || !user) {
                setLoading(false);
                return;
            }

            try {
                const token = user.token;
                const role = user.role;
                const authHeaders = {
                    'Authorization': `Bearer ${token}`
                };

                // Conditionally determine the API query based on the user's role.
                // A super_admin does not need to specify a tenant_id.
                const isSuperAdmin = role === 'super_admin';
                const tenantQuery = isSuperAdmin ? '' : `&tenant_id=eq.${user.tenantId}`;
                const tenantCheck = isSuperAdmin ? true : !!user.tenantId;

                if (!tenantCheck) {
                    throw new Error('❌ Missing tenant ID');
                }

                // --- API Call 1: Fetch Field Configurations ---
                const configResponse = await fetch(`/api/v1/tables/ap_field_config?${tenantQuery}`, {
                    headers: authHeaders
                });
                if (!configResponse.ok) throw new Error('Failed to fetch field configurations.');
                const fieldConfigurations = await configResponse.json();
                setFieldConfig(fieldConfigurations);

                // --- API Call 2: Fetch Invoice Data ---
                // We use the doc_id from the URL to fetch the invoice record
                const invoiceResponse = await fetch(`/api/v1/tables/ap_invoices?doc_id=eq.${invoiceId}${tenantQuery}`, {
                    headers: authHeaders
                });
                if (!invoiceResponse.ok) throw new Error('Failed to fetch invoice.');
                const invoice = (await invoiceResponse.json())[0];
                // FIX: Store the invoice_id from the fetched data
                if (invoice?.invoice_id) {
                    setInvoicePk(invoice.invoice_id);
                } else {
                    throw new Error('Invoice primary key (invoice_id) not found.');
                }

                let extractedData = {};
                if (invoice?.extracted_data) {
                    const parsed = typeof invoice.extracted_data.value === 'string' ? JSON.parse(invoice.extracted_data.value) : invoice.extracted_data;
                    extractedData = parsed.extracted_data || parsed;
                }

                const dataMap = new Map(Object.entries(extractedData));
                let rawLineItems = [];
                let lineItemKey = null;

                for (const [key, value] of dataMap.entries()) {
                    let potentialItems = null;

                    if (typeof value === 'string' && (value.trim().startsWith('[') || value.trim().startsWith('{'))) {
                        try {
                            const parsedValue = JSON.parse(value);
                            if (Array.isArray(parsedValue) && parsedValue.length > 0 && typeof parsedValue[0] === 'object') {
                                potentialItems = parsedValue;
                            }
                        } catch (e) {
                            const customParsed = parseCustomLineItemString(value);
                            if (customParsed.length > 0 && typeof customParsed[0] === 'object') {
                                potentialItems = customParsed;
                            }
                        }
                    } else if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'object') {
                        potentialItems = value;
                    }

                    if (potentialItems) {
                        rawLineItems = potentialItems;
                        lineItemKey = key;
                        break;
                    }
                }

                if (lineItemKey) {
                    dataMap.delete(lineItemKey);
                }

                const normalizedDataMap = new Map();
                for (const [key, value] of dataMap.entries()) {
                    const normalized = normalizeKey(key);
                    if (normalized) {
                        normalizedDataMap.set(normalized, value);
                    }
                }

                const initialFormData = {};
                fieldConfigurations
                    .filter((f) => !f.parent)
                    .forEach((config) => {
                        const normalizedConfigKey = normalizeKey(config.field_name);
                        let value = normalizedDataMap.get(normalizedConfigKey) ?? '';

                        // Format values based on field type
                        if (config.field_type === 'date') {
                            value = formatDateValue(value);
                        } else if (config.field_type === 'number' && typeof value === 'string') {
                            value = value.replace(/,/g, '');
                        }

                        initialFormData[config.field_name] = value;
                    });

                const poNumberFromOcr = normalizedDataMap.get('ponumber') || normalizedDataMap.get('ordernumber') || '';
                if (poNumberFromOcr) {
                    initialFormData['po_number'] = poNumberFromOcr;
                }

                const lineItemConfigs = fieldConfigurations.filter(f => f.parent);
                const orderedLineItemHeaders = lineItemConfigs.map(config => config.field_name);

                const columnProps = {};
                const normalizedKeyToOfficialKeyMap = new Map();
                lineItemConfigs.forEach(config => {
                    columnProps[config.field_name] = {
                        title: config.display_name || toTitleCase(config.field_name),
                        type: config.field_type,
                    };
                    normalizedKeyToOfficialKeyMap.set(normalizeKey(config.field_name), config.field_name);
                    if (config.display_name) {
                        normalizedKeyToOfficialKeyMap.set(normalizeKey(config.display_name), config.field_name);
                    }
                });

                if (rawLineItems.length > 0) {
                    const finalLineItems = rawLineItems.map(rawItem => {
                        const mappedItem = {};
                        for (const [rawKey, rawValue] of Object.entries(rawItem)) {
                            const officialKey = normalizedKeyToOfficialKeyMap.get(normalizeKey(rawKey));
                            if (officialKey) {
                                mappedItem[officialKey] = rawValue;
                            }
                        }

                        const completeItem = {};
                        orderedLineItemHeaders.forEach(header => {
                            let value = mappedItem[header] ?? '';
                            const fieldType = columnProps[header]?.type;

                            // Format line item values based on field type
                            if (fieldType === 'date') {
                                value = formatDateValue(value);
                            } else if (fieldType === 'number' && typeof value === 'string') {
                                value = value.replace(/,/g, '');
                            }
                            completeItem[header] = value;
                        });
                        return completeItem;
                    });

                    setLineItemTableHeaders(orderedLineItemHeaders);
                    setLineItemColumnProperties(columnProps);
                    initialFormData.lineItems = finalLineItems;
                } else {
                    setLineItemTableHeaders(orderedLineItemHeaders);
                    setLineItemColumnProperties(columnProps);
                    initialFormData.lineItems = [];
                }

                setFormData(initialFormData);

                // --- API Call 3: Fetch Document Path ---
                const docResponse = await fetch(`/api/v1/tables/ap_documents?doc_id=eq.${invoiceId}${tenantQuery}`, {
                    headers: authHeaders
                });
                if (docResponse.ok) {
                    const docDataArray = await docResponse.json();
                    if (docDataArray?.[0]?.file_path)
                        setInvoicePath(docDataArray[0].file_path);
                }
            } catch (error) {
                console.error('Error fetching initial data:', error);
                setFormData({});
                toast.error('Failed to load invoice data.');
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [invoiceId, user, toTitleCase, formatDateValue]);

    useEffect(() => {
        const fetchInvoiceFile = async () => {
            if (!invoicePath || !user?.token) return;
            // Revoke any existing URL to free up memory before fetching a new one
            if (fileUrl) {
                URL.revokeObjectURL(fileUrl);
                setFileUrl(null); // Clear state to show loading indicator if needed
            }
            try {
                const fullUrl = `/api/${invoicePath.replace(/^\/+/, '')}`;
                const response = await fetch(fullUrl, {
                    headers: {
                        'Accept': 'application/pdf',
                        'Authorization': `Bearer ${user.token}`
                    }
                });
                if (!response.ok) throw new Error('File fetch failed');
                const blob = await response.blob();
                const url = URL.createObjectURL(blob);
                setFileUrl(url);
            } catch (error) {
                console.error('Error fetching invoice file:', error);
                setFileUrl(null);
                toast.error('Failed to load invoice PDF preview.');
            }
        };
        fetchInvoiceFile();
        return () => {
            // Cleanup function to revoke the object URL when the component unmounts
            if (fileUrl) URL.revokeObjectURL(fileUrl);
        };
    }, [invoicePath, user?.token]); // Dependency array now only contains invoicePath and user.token

    useEffect(() => {
        if (!loading && formData) {
            validateForm();
        }
    }, [loading, formData, validateForm]);

    const handleFieldChange = (fieldName, value) => {
        if (!canEditInvoice) {
            toast.error("You do not have permission to edit this invoice.");
            return;
        }
        setFormData((prevData) => ({ ...prevData, [fieldName]: value }));
    };

    const handleLineItemChange = (itemIndex, fieldName, value) => {
        if (!canEditInvoice) {
            toast.error("You do not have permission to edit line items.");
            return;
        }
        setFormData((prevData) => {
            const newLineItems = [...(prevData.lineItems || [])];
            newLineItems[itemIndex] = { ...newLineItems[itemIndex], [fieldName]: value };
            return { ...prevData, lineItems: newLineItems };
        });
    };

    const updateInvoice = async (status, stage, extraInvoiceData = {}, extraDocumentData = {}) => {
        if (!canEditInvoice) {
            toast.error("You do not have permission to perform this action.");
            return false;
        }
        // FIX: Ensure that the invoicePk has been set before attempting the update
        if (!invoicePk) {
            toast.error("Invoice ID is missing. Cannot update.");
            return false;
        }
        try {
            const token = user.token;
            const role = user.role;
            
            const authHeaders = {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            };

            // FIX: Correct the invoice URL to use the primary key invoice_id
            const invoiceUrl = `/api/v1/tables/ap_invoices?invoice_id=eq.${invoicePk}`;
            const documentUrl = `/api/v1/tables/ap_documents?doc_id=eq.${invoiceId}`;

            // We must now explicitly add the tenant_id to the payload for the security rules
            // to validate the user's access.
            const invoicePayload = { status, stage, extracted_data: formData, tenant_id: user.tenantId, updated_at: new Date().toISOString(), ...extraInvoiceData };
            const documentPayload = { status, stage, tenant_id: user.tenantId, updated_at: new Date().toISOString(), ...extraDocumentData };
            
            const invoiceResponse = await fetch(invoiceUrl, { method: 'PATCH', headers: authHeaders, body: JSON.stringify(invoicePayload) });
            if (!invoiceResponse.ok) {
                const errorData = await invoiceResponse.json();
                throw new Error(`Invoice API Error: ${invoiceResponse.status} - ${errorData.message || ''}`);
            }

            const documentResponse = await fetch(documentUrl, { method: 'PATCH', headers: authHeaders, body: JSON.stringify(documentPayload) });
            if (!documentResponse.ok) {
                const errorData = await documentResponse.json();
                const errorMessage = errorData?.message || `Failed to update document for ID ${invoiceId}.`;
                throw new Error(`Document API Error: ${documentResponse.status} - ${errorMessage}`);
            }

            return true;
        } catch (error) {
            console.error(`Failed to update invoice to status: ${status}`, error);
            toast.error(`Failed to update invoice: ${error.message}`);
            return false;
        }
    };

    const handleReject = async () => {
        if (!validateForm('reject')) {
            toast.error('Please correct the errors before rejecting.');
            return;
        }
        if (await updateInvoice('rejected', 'Review', { comments: rejectionComment })) {
            toast.success('Invoice rejected.');
            navigate('/invoice_queue');
        }
    };

    const handleSendToReconciliation = async () => {
        if (!validateForm('default')) {
            toast.error('Please correct the errors before proceeding.');
            return;
        }
        if (await updateInvoice('reconciled', 'Review')) {
            toast.success('Invoice sent to Reconciliation!');
            navigate('/reconcile_queue');
        }
    };

    const handleApproveAndUpload = async () => {
        if (!validateForm('default')) {
            toast.error('Please correct the errors before proceeding.');
            return;
        }
        if (await updateInvoice('approved', 'Review')) {
            toast.success('Invoice approved & uploaded!');
            navigate('/invoice_queue');
        }
    };

    const handleReconcileWithPO = () => {
        // The `invoiceId` is the `doc_id` from the `ap_documents` table.
        // It is already correctly encrypted and passed to the PO editor.
        navigate(`/po_editor/${encryptId(invoiceId)}`);
    };

    const handleBack = () => {
        navigate(-1);
    };

    if (loading || !invoiceId) return null;
    if (!formData || Object.keys(formData).length === 0)
        return (
            <div className="page-status-view error">
                <X size={48} />
                <p>Could not load data for Invoice #{invoiceId}</p>
            </div>
        );

    return (
            <InvoiceFormUI
                invoiceId={invoiceId}
                formData={formData}
                fieldConfig={fieldConfig}
                errors={errors}
                fileUrl={fileUrl}
                lineItemTableHeaders={lineItemTableHeaders}
                lineItemColumnProperties={lineItemColumnProperties}
                onFieldChange={handleFieldChange}
                onLineItemChange={handleLineItemChange}
                onReject={handleReject}
                onSendToReconciliation={handleSendToReconciliation}
                onApproveAndUpload={handleApproveAndUpload}
                rejectionComment={rejectionComment}
                setRejectionComment={setRejectionComment}
                validateForm={validateForm}
                canEditInvoice={canEditInvoice}
                onReconcileWithPO={handleReconcileWithPO}
                onBack={handleBack}
            />
    );
};

export default Editor;
