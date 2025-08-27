import React, { useState, useEffect } from 'react';
import {
    UploadCloud,
    CheckCircle,
    AlertTriangle,
    Ban,
    FileSearch,
    FileCheck2,
    FileX,
} from 'lucide-react';
import { Bar, Pie } from 'react-chartjs-2';
import 'chart.js/auto'; // Required for Chart.js to auto-register controllers, elements, and scales
import axios from 'axios'; // Import axios for API calls
import { useSelector } from 'react-redux'; // Import useSelector to access Redux state

const Dashboard = () => {
    // Get user from Redux store using useSelector
    const user = useSelector(state => state.auth.user);
    const token = user?.token;
    const [stats, setStats] = useState(null);

    // Effect to fetch statistics when user data is available
    useEffect(() => {
        const fetchStats = async () => {
            // Guard clause: do not fetch if user or token is missing
            if (!user || !token) {
                console.warn('User or token not available, cannot fetch stats.');
                return;
            }

            const config = {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            };

            try {
                let documentsRes;
                let invoicesRes;
                let reconcileRes;

                // Conditional API calls based on user role
                if (user.role === 'super_admin') {
                    // Super Admin: Fetch all records, no tenant_admin or user filter
                    documentsRes = await axios.get(`/api/v1/tables/ap_documents`, config);
                    invoicesRes = await axios.get(`/api/v1/tables/ap_invoices`, config);
                    reconcileRes = await axios.get(`/api/v1/tables/ap_reconcile`, config);
                } else {
                    // All other roles: Fetch all records for their tenant_admin
                    const tenantId = user.tenantId;
                    documentsRes = await axios.get(
                        `/api/v1/tables/ap_documents?tenant_id=eq.${tenantId}`, config
                    );
                    invoicesRes = await axios.get(
                        `/api/v1/tables/ap_invoices?tenant_id=eq.${tenantId}`, config
                    );
                    reconcileRes = await axios.get(
                        `/api/v1/tables/ap_reconcile?tenant_id=eq.${tenantId}`, config
                    );
                }

                const documents = documentsRes.data;
                const invoices = invoicesRes.data;
                const reconciliations = reconcileRes.data;

                // Calculate various statistics based on the fetched data
                const invoiceUploaded = documents.length;
                const invoiceDraft = invoices.filter(
                    (inv) => inv.status === 'pending'
                ).length;
                const invoiceReviewed = invoices.filter(
                    (inv) => inv.status === 'approved'
                ).length;
                const invoiceRejected = invoices.filter(
                    (inv) => inv.status === 'rejected'
                ).length;

                const reconDraft = reconciliations.filter(
                    (rec) => rec.status === 'pending'
                ).length;
                const reconCompleted = reconciliations.filter(
                    (rec) => rec.status === 'completed'
                ).length;
                const reconRejected = reconciliations.filter(
                    (rec) => rec.status === 'rejected'
                ).length;

                // Store the calculated statistics in state
                const calculatedStats = {
                    invoiceUploaded,
                    invoiceDraft,
                    invoiceReviewed,
                    invoiceRejected,
                    reconDraft,
                    reconCompleted,
                    reconRejected,
                };

                console.log('📊 Dashboard API response (calculated):', calculatedStats);
                setStats(calculatedStats);
            } catch (err) {
                console.error('Failed to fetch stats:', err);
                setStats({}); // Set empty stats on error to prevent infinite loading
            }
        };

        // Fetch stats if user data is loaded. The TableConfigExists check has been removed.
        if (user) {
            fetchStats();
        }
    }, [user, token]); // Re-run this effect whenever the 'user' or 'token' object changes from Redux

    // Helper function to render individual statistic cards
    const renderCard = (icon, label, value, color) => (
        <div className="card">
            <div className="icon-box" style={{ backgroundColor: color + '20' }}>
                {React.createElement(icon, { size: 28, color })}
            </div>
            <div className="value" style={{ color }}>
                {value}
            </div>
            <div className="label">{label}</div>
        </div>
    );

    // Display loading message if user data is not yet loaded or stats are still fetching.
    // The TableConfigExists check has been removed from this condition.
    if (!user || !stats) {
        return (
            <div className="loading-message">
                Loading dashboard data...
            </div>
        );
    }
    
    // Configuration for different sections of the dashboard, including icons and colors
    const sectionConfig = [
        {
            title: 'Invoice Status Overview',
            items: [
                {
                    label: 'Invoice Uploaded',
                    value: stats.invoiceUploaded,
                    icon: UploadCloud,
                    color: '#3498db',
                },
                {
                    label: 'For Review',
                    value: stats.invoiceDraft,
                    icon: FileSearch,
                    color: '#f39c12',
                },
                {
                    label: 'Review Completed',
                    value: stats.invoiceReviewed,
                    icon: CheckCircle,
                    color: '#2ecc71',
                },
                {
                    label: 'Rejected',
                    value: stats.invoiceRejected,
                    icon: FileX,
                    color: '#e74c3c',
                },
            ],
        },
        {
            title: 'Reconciliation Status Overview',
            items: [
                {
                    label: 'For Review',
                    value: stats.reconDraft,
                    icon: FileSearch,
                    color: '#f39c12',
                },
                {
                    label: 'Review Completed',
                    value: stats.reconCompleted,
                    icon: CheckCircle,
                    color: '#2ecc71',
                },
                {
                    label: 'Rejected',
                    value: stats.reconRejected,
                    icon: FileX,
                    color: '#e74c3c',
                },
            ],
        },
        {
            title: 'Final Summary',
            items: [
                {
                    label: 'Invoice Review Completed',
                    value: stats.invoiceReviewed,
                    icon: CheckCircle,
                    color: '#2ecc71',
                },
                {
                    label: 'Reconciliation Completed',
                    value: stats.reconCompleted,
                    icon: FileCheck2,
                    color: '#27ae60',
                },
                {
                    label: 'Total Rejected',
                    value: stats.invoiceRejected + stats.reconRejected,
                    icon: Ban,
                    color: '#c0392b',
                },
            ],
        },
    ];

    // Data for the Pie chart
    const pieData = {
        labels: ['Uploaded', 'Review Completed', 'Rejected'],
        datasets: [
            {
                data: [
                    stats.invoiceUploaded,
                    stats.invoiceReviewed,
                    stats.invoiceRejected,
                ],
                backgroundColor: ['#3498db', '#2ecc71', '#e74c3c'],
                borderColor: ['#2980b9', '#27ae60', '#c0392b'],
                borderWidth: 2,
            },
        ],
    };

    // Data for the Bar chart
    const barData = {
        labels: ['Invoice Review', 'Reconciliation'],
        datasets: [
            {
                label: 'Completed',
                data: [stats.invoiceReviewed, stats.reconCompleted],
                backgroundColor: '#2ecc71',
                borderRadius: 6,
            },
            {
                label: 'Rejected',
                data: [stats.invoiceRejected, stats.reconRejected],
                backgroundColor: '#e74c3c',
                borderRadius: 6,
            },
        ],
    };

    return (
        <div className="dashboard">
            {/* Link to Poppins font from Google Fonts */}
            <link
                href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap"
                rel="stylesheet"
            />

            {/* Render each dashboard section */}
            {sectionConfig.map((section, i) => (
                <div className="dashboard-section" key={i}>
                    <h2 className="section-heading">{section.title}</h2>
                    <div className="stats-grid">
                        {section.items.map((stat, index) =>
                            renderCard(stat.icon, stat.label, stat.value, stat.color)
                        )}
                    </div>
                </div>
            ))}

            {/* Visual Insights section with charts */}
            <div className="dashboard-section visual-insights">
                <h2 className="section-heading" style={{ textAlign: 'left' }}>
                    Visual Insights
                </h2>
                <div className="chart-grid">
                    <div className="chart-box">
                        <h4>Invoice Distribution</h4>
                        <div className="chart-wrapper">
                            <Pie
                                data={pieData}
                                options={{
                                    responsive: true,
                                    maintainAspectRatio: false,
                                    plugins: {
                                        legend: {
                                            position: 'bottom',
                                            labels: {
                                                color: '#34495e',
                                                font: { size: 13, family: 'Poppins' },
                                            },
                                        },
                                        tooltip: {
                                            bodyFont: { family: 'Poppins' },
                                            titleFont: { family: 'Poppins' },
                                        },
                                    },
                                }}
                            />
                        </div>
                    </div>
                    <div className="chart-box">
                        <h4>Review Outcomes</h4>
                        <div className="chart-wrapper">
                            <Bar
                                data={barData}
                                options={{
                                    responsive: true,
                                    maintainAspectRatio: false,
                                    plugins: {
                                        legend: {
                                            position: 'bottom',
                                            labels: {
                                                color: '#34495e',
                                                font: { size: 13, family: 'Poppins' },
                                            },
                                        },
                                        tooltip: {
                                            callbacks: {
                                                label: (ctx) => ` ${ctx.dataset.label}: ${ctx.raw}`,
                                            },
                                            bodyFont: { family: 'Poppins' },
                                            titleFont: { family: 'Poppins' },
                                        },
                                    },
                                    scales: {
                                        y: {
                                            beginAtZero: true,
                                            ticks: {
                                                stepSize: 1,
                                                color: '#6b7280',
                                                font: { family: 'Poppins' },
                                            },
                                            grid: {
                                                color: '#e5e7eb',
                                                drawBorder: false,
                                            },
                                        },
                                        x: {
                                            ticks: {
                                                color: '#6b7280',
                                                font: { family: 'Poppins' },
                                            },
                                            grid: {
                                                display: false,
                                            },
                                        },
                                    },
                                }}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {/* Global styles for the dashboard and its elements */}
            <style>{`
                /* Apply Poppins font globally to the dashboard */
                .dashboard {
                    padding: 20px;
                    font-family: 'Poppins', sans-serif;
                    background: linear-gradient(135deg, #f8fafc 0%, #e0f2fe 100%);
                    min-height: 100vh; /* Ensure it takes full viewport height */
                    box-sizing: border-box; /* Include padding in element's total width and height */
                }

                .dashboard-section {
                    margin-bottom: 20px;
                    background: white; /* Add background to sections for better visual separation */
                    padding: 0px 30px 20px 30px;
                    border-radius: 16px;
                    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.08); /* Stronger shadow for depth */
                    border: 1px solid #e0e6ed;
                }

                .section-heading {
                    font-size: 20px; /* Slightly larger heading */
                    font-weight: 700;
                    color: #2c3e50;
                    margin-bottom: 20px; /* More space below heading */
                    position: relative;
                    padding-bottom: 10px; /* Space for the underline effect */
                }

                .section-heading::after {
                    content: '';
                    position: absolute;
                    left: 0;
                    bottom: 0; /* Position at the bottom of the padding */
                    height: 4px; /* Thicker underline */
                    width: 70px; /* Longer underline */
                    background: #6366f1;
                    border-radius: 2px;
                }

                .stats-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
                    gap: 28px; /* Slightly larger gap */
                }

                .card {
                    background: #ffffff; /* White background for cards */
                    padding: 10px; /* Increased padding */
                    border-radius: 14px; /* More rounded corners */
                    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.07); /* Enhanced shadow */
                    text-align: center;
                    border: 1px solid #f0f2f5; /* Lighter border */
                    transition: all 0.3s ease-in-out; /* Smooth transition for all properties */
                    display: flex; /* Use flexbox for internal alignment */
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                }

                .card:hover {
                    transform: translateY(-8px) scale(1.02); /* More pronounced lift and slight scale */
                    box-shadow: 0 12px 28px rgba(0,0,0,0.15); /* Stronger shadow on hover */
                }

                .icon-box { 
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 40px; /* Larger icon box */
                    height: 40px; /* Larger icon box */
                    margin: 0 auto 5px; /* More margin below icon */
                    border-radius: 50%;
                    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); /* Subtle shadow for icon box */
                }

                .value {
                    font-size: 25px; /* Larger value font size */
                    font-weight: 700;
                    // margin-bottom: 5px;
                    color: #2c3e50; /* Darker color for values */
                }

                .label {
                    font-size: 15px; /* Slightly larger label font size */
                    color: #7f8c8d;
                    font-weight: 500; /* Medium weight for labels */
                }

                .visual-insights {
                    background: linear-gradient(180deg, #f8fafc 0%, #ffffff 100%);
                    border-radius: 18px;
                    padding: 30px; /* Increased padding */
                    box-shadow: 0 8px 25px rgba(0, 0, 0, 0.08); /* Stronger shadow */
                    border: 1px solid #e5e7eb;
                    max-width: 100%;
                    margin: 0 auto;
                    text-align: center;
                }

                .chart-grid {
                    display: flex;
                    flex-wrap: wrap;
                    justify-content: center;
                    gap: 40px; /* Increased gap between charts */
                    margin-top: 30px;
                }

                .chart-box {
                    width: 100%;
                    max-width: 500px; /* Slightly larger max-width for charts */
                    background: white;
                    padding: 30px; /* Increased padding */
                    border-radius: 16px; /* More rounded corners */
                    box-shadow: 0 5px 15px rgba(0, 0, 0, 0.06); /* Refined shadow */
                    transition: transform 0.3s ease-in-out, filter 0.3s ease-in-out; /* Add filter to transition */
                    text-align: center;
                    border: 1px solid #f0f2f5;
                }

                .chart-box:hover {
                    transform: translateY(-6px); /* More lift on hover */
                    filter: drop-shadow(0 0 15px rgba(99, 102, 241, 0.4)); /* Blue glow effect */
                }

                .chart-box h4 {
                    font-size: 18px; /* Slightly larger chart title */
                    font-weight: 600;
                    margin-bottom: 20px;
                    color: #2c3e50;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 10px;
                }

                .chart-wrapper {
                    position: relative; /* Needed for responsive charts */
                    height: 300px; /* Fixed height for charts to ensure consistent sizing */
                    width: 100%; /* Take full width of parent */
                    display: flex;
                    justify-content: center;
                    align-items: center;
                }

                /* Responsive adjustments */
                @media (max-width: 1024px) {
                    .dashboard {
                        padding: 20px; /* Adjust padding for tablets */
                    }
                    .stats-grid {
                        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
                        gap: 20px;
                    }
                    .chart-grid {
                        flex-direction: column; /* Stack charts vertically on smaller screens */
                        align-items: center;
                    }
                    .chart-box {
                        max-width: 90%; /* Adjust chart box width */
                    }
                }

                @media (max-width: 768px) {
                    .dashboard {
                        padding: 15px; /* More compact padding for mobile */
                    }
                    .section-heading {
                        font-size: 20px;
                        margin-bottom: 15px;
                    }
                    .stats-grid {
                        grid-template-columns: 1fr; /* Single column layout for cards on mobile */
                        gap: 15px;
                    }
                    .card {
                        padding: 20px;
                    }
                    .value {
                        font-size: 28px;
                    }
                    .icon-box {
                        width: 50px;
                        height: 50px;
                        margin-bottom: 10px;
                    }
                    .chart-box {
                        padding: 20px;
                        max-width: 100%;
                    }
                    .chart-wrapper {
                        height: 250px; /* Adjust chart height for mobile */
                    }
                }
            `}</style>
        </div>
    );
};

export default Dashboard;
