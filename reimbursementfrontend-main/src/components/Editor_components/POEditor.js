import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { X } from 'lucide-react';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useSelector } from 'react-redux';

import POFormUI from '../common/POFormUI';
import '../styles/poeditor.css';
import { canUserEdit } from '../../permissions';
import { encryptId, decryptId } from '../../utils/cryptoUtils';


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


const POEditor = () => {
    const { poId: encryptedPoId } = useParams();
    const poId = useMemo(() => decryptId(encryptedPoId), [encryptedPoId]);
    const navigate = useNavigate();
    const [poData, setPoData] = useState(null);
    const [invoiceExtractedDataForPreview, setInvoiceExtractedDataForPreview] = useState(null);
    const [fieldConfig, setFieldConfig] = useState([]);
    const [loading, setLoading] = useState(true);
    const [poErrors, setPoErrors] = useState({});
    const [invoiceErrors, setInvoiceErrors] = useState({});
    const [lineItemTableHeaders, setLineItemTableHeaders] = useState([]);
    const [lineItemColumnProperties, setLineItemColumnProperties] = useState({});
    const [invoiceLineItemTableHeaders, setInvoiceLineItemTableHeaders] = useState([]);
    const [rejectionComment, setRejectionComment] = useState('');
    const [isUpdating, setIsUpdating] = useState(false);

    const user = useSelector(state => state.auth.user);
    const userRole = user?.role;
    const token = user?.token;

    const canEditPO = user ? canUserEdit(userRole, 'po_approve_reject') : false;

    const toTitleCase = useCallback((str) => {
        if (typeof str !== 'string' || !str) return '';
        // Handle "P O Number" specifically to be "PO Number"
        if (str.toLowerCase() === 'p o number') {
            return 'PO Number';
        }
        return str
            .replace(/([A-Z])/g, ' $1')
            .replace(/^./, (char) => char.toUpperCase())
            .replace(/_/g, ' ');
    }, []);

    const inferType = useCallback((value) => {
        if (
            typeof value === 'number' ||
            (typeof value === 'string' &&
                !isNaN(Number(value)) &&
                value.trim() !== '')
        )
            return 'number';
        if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))
            return 'date';
        if (typeof value === 'boolean') return 'boolean';
        return 'string';
    }, []);

    const validateForm = useCallback((currentPoData, currentInvoiceData, currentRejectionComment, action = 'default') => {
        const newPoErrors = {};
        const newInvoiceErrors = {};
        let isValid = true;

        // Validate PO General Fields for data integrity (errors are not displayed for these read-only fields)
        Object.keys(currentPoData || {}).forEach((fieldName) => {
            if (fieldName === 'lineItems' || fieldName === 'comments') {
                return;
            }
            if (fieldName === 'comments' && action !== 'reject') {
                return;
            }

            const value = currentPoData[fieldName];
            const isEmpty = value === null || value === undefined || String(value).trim() === '';
            const fieldType = inferType(value);

            if (isEmpty) {
                isValid = false;
            } else if (fieldType === 'number' && isNaN(Number(value))) {
                isValid = false;
            } else if (fieldType === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
                isValid = false;
            }
        });

        // Validate Invoice General Fields (these are editable, so errors will be displayed)
        const allInvoiceFieldNames = new Set([
            ...fieldConfig.filter(f => !f.parent).map(f => f.field_name),
            ...Object.keys(currentInvoiceData || {}).filter(key => key !== 'lineItems')
        ]);

        allInvoiceFieldNames.forEach((fieldName) => {
            const value = currentInvoiceData[fieldName];
            const isEmpty =
                value === null || value === undefined || String(value).trim() === '' || String(value).trim().toLowerCase() === 'n/a';
            const fieldConfigItem = fieldConfig.find(f => f.field_name === fieldName);
            const fieldType = fieldConfigItem?.field_type || 'string';

            if (isEmpty) {
                newInvoiceErrors[fieldName] = `${toTitleCase(fieldName)} is required.`;
                isValid = false;
            } else if (
                fieldType === 'number' &&
                isNaN(Number(value))
            ) {
                newInvoiceErrors[fieldName] =
                    `${toTitleCase(fieldName)} must be a number.`;
                isValid = false;
            } else if (
                fieldType === 'date' &&
                !/^\d{4}-\d{2}-\d{2}$/.test(value)
            ) {
                newInvoiceErrors[fieldName] =
                    `${toTitleCase(fieldName)} must be a valid date (YYYY-MM-DD).`;
                isValid = false;
            } else {
                newInvoiceErrors[fieldName] = '';
            }
        });


        if (action === 'reject') {
            if (!currentRejectionComment || currentRejectionComment.trim() === '') {
                newPoErrors.rejectionComment = 'Rejection reason is required.';
                isValid = false;
            } else {
                newPoErrors.rejectionComment = '';
            }
        }

        // Validate PO Line Items for data integrity (errors not displayed)
        if (currentPoData.lineItems && Array.isArray(currentPoData.lineItems)) {
            currentPoData.lineItems.forEach((item) => {
                lineItemTableHeaders.forEach((headerKey) => {
                    const type = lineItemColumnProperties[headerKey]?.type || 'string';
                    const value = item[headerKey];
                    const isEmpty =
                        value === null ||
                        value === undefined ||
                        String(value).trim() === '';

                    if (isEmpty) {
                        isValid = false;
                    } else if (type === 'number' && isNaN(Number(value))) {
                        isValid = false;
                    }
                });
            });
        }

        // Validate Invoice Line Items (read-only, but highlight if empty/N/A)
        if (currentInvoiceData.lineItems && Array.isArray(currentInvoiceData.lineItems)) {
            currentInvoiceData.lineItems.forEach((item, itemIndex) => {
                const invoiceLineItemHeaders = Object.keys(item);
                invoiceLineItemHeaders.forEach((headerKey) => {
                    const value = item[headerKey];
                    const isEmptyOrNA =
                        value === null ||
                        value === undefined ||
                        String(value).trim() === '' ||
                        String(value).trim().toLowerCase() === 'n/a';

                    if (isEmptyOrNA) {
                        if (!newInvoiceErrors.lineItems) newInvoiceErrors.lineItems = [];
                        if (!newInvoiceErrors.lineItems[itemIndex])
                            newInvoiceErrors.lineItems[itemIndex] = {};
                        newInvoiceErrors.lineItems[itemIndex][headerKey] =
                            `${toTitleCase(headerKey)} is required.`;
                    } else {
                        if (!newInvoiceErrors.lineItems) newInvoiceErrors.lineItems = [];
                        if (!newInvoiceErrors.lineItems[itemIndex])
                            newInvoiceErrors.lineItems[itemIndex] = {};
                        newInvoiceErrors.lineItems[itemIndex][headerKey] = '';
                    }
                });
            });
        }


        setPoErrors(newPoErrors);
        setInvoiceErrors(newInvoiceErrors);
        return isValid;
    }, [
        fieldConfig,
        lineItemTableHeaders,
        lineItemColumnProperties,
        toTitleCase,
        inferType,
    ]);

    useEffect(() => {
        const fetchAllData = async () => {
            // Clear all state when the poId changes
            setLoading(true);
            setPoData(null);
            setInvoiceExtractedDataForPreview(null);
            setFieldConfig([]);
            setPoErrors({});
            setInvoiceErrors({});
            setLineItemTableHeaders([]);
            setLineItemColumnProperties({});
            setInvoiceLineItemTableHeaders([]);
            setRejectionComment('');

            if (!poId || !user || !token) {
                setLoading(false);
                return;
            }
            try {
                const tenantId = user?.tenantId;
                if (!tenantId) {
                    throw new Error('❌ Missing tenant ID in session. Please log in again.');
                }

                // --- 1. Fetch PO Data ---
                const poResponse = await axios.get(`/api/v1/tables/ap_pos?doc_id=eq.${poId}&tenant_id=${tenantId}`, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });
                if (!poResponse.data) {
                    throw new Error(`Failed to fetch PO.`);
                }
                const po = poResponse.data[0];

                let extractedPOData = {};
                if (po?.extracted_data) {
                    try {
                        extractedPOData =
                            typeof po.extracted_data === 'string'
                                ? JSON.parse(po.extracted_data)
                                : po.extracted_data;

                        if (extractedPOData.value) {
                            extractedPOData = JSON.parse(extractedPOData.value);
                        }
                    } catch (e) {
                        console.error('Failed to parse PO extracted_data', e);
                        extractedPOData = {};
                    }
                }

                let initialPoData = { ...extractedPOData };
                let rawLineItems = [];
                const potentialLineItemKeys = ['lineitems', 'items', 'itemizeddetails', 'details', 'table', 'line items'];
                let foundLineItemKey = null;

                for (const key of Object.keys(extractedPOData)) {
                    const normalizedKey = normalizeKey(key);
                    if (potentialLineItemKeys.includes(normalizedKey)) {
                        let value = extractedPOData[key];
                        if (Array.isArray(value)) {
                            rawLineItems = value;
                            foundLineItemKey = key;
                            break;
                        }
                    }
                }

                if (foundLineItemKey) {
                    delete initialPoData[foundLineItemKey];
                }

                if (rawLineItems.length > 0) {
                    const uniqueHeaders = Array.from(
                        rawLineItems.reduce((acc, item) => {
                            Object.keys(item).forEach(key => acc.add(key));
                            return acc;
                        }, new Set())
                    );
                    
                    // Define the desired order of columns
                    const desiredOrder = [
                        'Serial Numbers',
                        'Description',
                        'Hsn',
                        'Quantity',
                        'Unit',
                        'Rate',
                        'Amount'
                    ];

                    const orderedHeaders = [];
                    const remainingHeaders = new Set(uniqueHeaders);

                    // Add desired headers in the specified order if they exist
                    desiredOrder.forEach(header => {
                        const normalizedHeader = normalizeKey(header);
                        const actualHeader = uniqueHeaders.find(uh => normalizeKey(uh) === normalizedHeader);
                        if (actualHeader) {
                            orderedHeaders.push(actualHeader);
                            remainingHeaders.delete(actualHeader);
                        }
                    });

                    // Add any remaining headers to the end
                    remainingHeaders.forEach(header => orderedHeaders.push(header));
                    
                    setLineItemTableHeaders(orderedHeaders);

                    const finalLineItems = rawLineItems.map((item) => {
                        const completeItem = {};
                        orderedHeaders.forEach((header) => {
                            completeItem[header] = item[header] ?? '';
                        });
                        return completeItem;
                    });
                    
                    const columnProps = {};
                    orderedHeaders.forEach((header) => {
                        const firstValue = finalLineItems[0]?.[header];
                        columnProps[header] = {
                            title: toTitleCase(header),
                            type: inferType(firstValue),
                        };
                    });
                    setLineItemColumnProperties(columnProps);
                    initialPoData.lineItems = finalLineItems;
                } else {
                    initialPoData.lineItems = [];
                }
                setPoData(initialPoData);


                // --- 2. Fetch Invoice Data and Field Config Separately ---
                const [configResponse, invoiceResponse] = await Promise.all([
                    axios.get(`/api/v1/tables/ap_field_config?tenant_id=${tenantId}`, { headers: { Authorization: `Bearer ${token}` } }),
                    axios.get(`/api/v1/tables/ap_invoices?doc_id=eq.${poId}`, { headers: { Authorization: `Bearer ${token}` } })
                ]);
                if (!configResponse.data) {
                    throw new Error(`Failed to fetch field configurations.`);
                }
                const fieldConfigurations = configResponse.data;
                setFieldConfig(fieldConfigurations);

                // Extract ordered invoice line item headers from the config
                const orderedInvoiceLineItemHeaders = fieldConfigurations
                    .filter(f => f.parent === 'Line Items')
                    .map(f => f.field_name);
                setInvoiceLineItemTableHeaders(orderedInvoiceLineItemHeaders);


                let extractedInvoiceData = {};
                if (invoiceResponse.data?.[0]?.extracted_data) {
                    const parsedInvoiceData =
                        typeof invoiceResponse.data[0].extracted_data.value === 'string'
                            ? JSON.parse(invoiceResponse.data[0].extracted_data.value)
                            : invoiceResponse.data[0].extracted_data;
                    extractedInvoiceData = parsedInvoiceData.extracted_data || parsedInvoiceData;
                }

                // Create a map for quick lookups from normalized keys
                const normalizedInvoiceDataMap = new Map();
                for (const [key, value] of Object.entries(extractedInvoiceData)) {
                    const normalized = normalizeKey(key);
                    if (normalized) {
                        normalizedInvoiceDataMap.set(normalized, value);
                    }
                }

                const initialInvoiceData = {};
                // Iterate over the ordered fieldConfigurations array to build the initialInvoiceData object
                fieldConfigurations
                    .filter((f) => !f.parent)
                    .forEach((config) => {
                        const normalizedConfigKey = normalizeKey(config.field_name);
                        initialInvoiceData[config.field_name] =
                            normalizedInvoiceDataMap.get(normalizedConfigKey) ?? '';
                    });

                let rawInvoiceLineItems = [];
                for (const key of potentialLineItemKeys) {
                    const normalizedKey = normalizeKey(key);
                    if (normalizedInvoiceDataMap.has(normalizedKey)) {
                        let value = normalizedInvoiceDataMap.get(normalizedKey);
                        if (Array.isArray(value)) {
                            rawInvoiceLineItems = value;
                            break;
                        }
                    }
                }
                initialInvoiceData.lineItems = rawInvoiceLineItems;
                setInvoiceExtractedDataForPreview(initialInvoiceData);


            } catch (error) {
                console.error('Error fetching initial data:', error);
                setPoData({});
                setInvoiceExtractedDataForPreview({});
                toast.error('Failed to load PO and Invoice data.');
            } finally {
                setLoading(false);
            }
        };
        if (user) {
            fetchAllData();
        }
    }, [poId, inferType, toTitleCase, user, token]);

    useEffect(() => {
        if (!loading && poData && invoiceExtractedDataForPreview) {
            const formIsValid = validateForm(poData, invoiceExtractedDataForPreview, rejectionComment);
            console.log('Form is valid:', formIsValid);
        }
    }, [loading, poData, invoiceExtractedDataForPreview, rejectionComment, validateForm]);

    const handleInvoiceFieldChange = (fieldName, value) => {
        if (!canEditPO) {
            toast.error("You do not have permission to edit invoice data.");
            return;
        }
        setInvoiceExtractedDataForPreview((prevData) => {
            const updatedData = { ...prevData, [fieldName]: value };
            validateForm(poData, updatedData, rejectionComment);
            return updatedData;
        });
    };

    const updatePO = async (status, stage, extraPOData = {}) => {
        if (!canEditPO) {
            toast.error("You do not have permission to perform this action.");
            return false;
        }

        const formIsValid = validateForm(poData, invoiceExtractedDataForPreview, rejectionComment, status === 'rejected' ? 'reject' : 'default');
        if (!formIsValid) {
            toast.error('Please correct errors before proceeding.');
            return false;
        }
        
        setIsUpdating(true); // Start loading

        try {
            const tenantId = user.tenantId;
            if (!tenantId) throw new Error('Tenant ID not found.');
            if (!token) throw new Error('Authentication token not found.');

            const poPayload = {
                status,
                stage,
                extracted_data: poData,
                updated_at: new Date().toISOString(),
                ...extraPOData,
            };
            const poResponse = await axios.patch(`/api/v1/tables/ap_pos?doc_id=eq.${poId}`, poPayload, {
                headers: { 
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
            });
            if (poResponse.status !== 200) {
                const errorData = await poResponse.data;
                throw new Error(`PO API Error: ${poResponse.status} - ${errorData.message || 'Unknown error'}`);
            }

            const documentPayload = { status, stage, updated_at: new Date().toISOString() };
            const documentResponse = await axios.patch(`/api/v1/tables/ap_documents?doc_id=eq.${poId}`, documentPayload, {
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                }
            });
            if (documentResponse.status !== 200) {
                const errorData = await documentResponse.data;
                throw new Error(`Document API Error: ${documentResponse.status} - ${errorData.message || 'Unknown error'}`);
            }

            return true;
        } catch (error) {
            toast.error(`Failed to update Purchase Order: ${error.message}`);
            return false;
        } finally {
            setIsUpdating(false); // Stop loading
        }
    };

    const handleReject = async () => {
        if (await updatePO('rejected', 'Review', { comments: rejectionComment })) {
            toast.success('Purchase Order rejected.');
            // navigate('/po_queue');
        }
    };

    const handleSendToReconciliation = async () => {
        if (await updatePO('reconciled', 'Review')) {
            toast.success('Purchase Order sent to Reconciliation!');
            navigate('/po_queue'); // Updated navigation to PO queue
        }
    };

    const handleApproveAndUpload = async () => {
        if (await updatePO('approved', 'Review')) {
            toast.success('Purchase Order approved & uploaded!');
            // navigate('/po_queue');
        }
    };

    if (loading || !poId) return null;
    if (!poData)
        return (
            <div className="page-status-view error">
                <X size={48} />
                <p>Could not load data for Purchase Order #{poId}</p>
            </div>
        );

    return (
        <>
            <POFormUI
                poData={poData}
                invoiceExtractedData={invoiceExtractedDataForPreview}
                fieldConfig={fieldConfig}
                poErrors={poErrors}
                invoiceErrors={invoiceErrors}
                lineItemTableHeaders={lineItemTableHeaders}
                invoiceLineItemTableHeaders={invoiceLineItemTableHeaders}
                onInvoiceFieldChange={handleInvoiceFieldChange}
                onReject={handleReject}
                onSendToReconciliation={handleSendToReconciliation}
                onApproveAndUpload={handleApproveAndUpload}
                rejectionComment={rejectionComment}
                setRejectionComment={setRejectionComment}
                canEditPO={canEditPO}
                isUpdating={isUpdating} // Pass loading state to the UI
            />
            <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} />
        </>
    );
};

export default POEditor;
