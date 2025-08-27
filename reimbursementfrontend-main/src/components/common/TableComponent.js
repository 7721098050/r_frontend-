import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { ChevronUp, ChevronDown, Search, Calendar, X } from 'lucide-react';

const TableComponent = ({
  data,
  columns,
  columnFilters,
  setColumnFilters,
  sortField,
  setSortField,
  sortAsc,
  setSortAsc,
  page,
  setPage,
  onRowClick,
  emptyMessage = "No data found matching your criteria.",
  pageSize = 10, // Use prop for page size
}) => {

  // Use local state for column filters to allow immediate UI updates
  // while still syncing with parent's columnFilters prop for external control (e.g., clear all)
  const [localColumnFilters, setLocalColumnFilters] = useState(columnFilters);

  // Sync local filters with external prop changes
  useEffect(() => {
    setLocalColumnFilters(columnFilters);
  }, [columnFilters]);

  // Handle filter changes from input fields
  const handleFilterChange = useCallback((key, value) => {
    setLocalColumnFilters(prev => ({ ...prev, [key]: value }));
    setPage(1); // Reset page on filter change
  }, [setPage]);

  // Memoized filtered and sorted data to optimize performance
  const filteredAndSortedData = useMemo(() => {
    let result = [...data];

    // Apply column filters
    result = result.filter(item => {
      return columns.every(col => {
        const filterValue = localColumnFilters[col.key];
        if (!filterValue) return true; // No filter applied for this column

        const itemValue = item[col.key];
        const columnDefinition = columns.find(c => c.key === col.key);

        if (columnDefinition?.filterType === 'date') {
          // Handle date filtering
          if (!itemValue) return false; // Item has no date, cannot match filter

          try {
            // Parse filter date (from type="date" input, it will be YYYY-MM-DD)
            const parsedFilterDate = new Date(filterValue);
            // Parse item date (assuming ISO string or similar that Date constructor handles)
            const parsedItemDate = new Date(itemValue);

            // Ensure both dates are valid
            if (isNaN(parsedFilterDate.getTime()) || isNaN(parsedItemDate.getTime())) {
              console.warn(`Invalid date encountered during filtering: filterValue=${filterValue}, itemValue=${itemValue}`);
              return true; // Treat as no filter if dates are invalid to avoid false negatives
            }

            // Set both dates to start of day to ensure accurate day-level comparison
            parsedFilterDate.setHours(0, 0, 0, 0);
            parsedItemDate.setHours(0, 0, 0, 0);

            // For a single date input, we typically want items created ON or AFTER that date
            return parsedItemDate >= parsedFilterDate;

          } catch (e) {
            console.error(`Error processing date filter for column ${col.key}:`, e);
            return true; // If there's an error, don't filter this item out
          }
        } else if (columnDefinition?.filterType === 'select') {
          // Handle select filtering
          return String(itemValue).toLowerCase() === String(filterValue).toLowerCase();
        } else if (columnDefinition?.filterType === 'number') {
          // Handle number filtering
          const numItemValue = parseFloat(itemValue);
          const filterNumValue = parseFloat(filterValue);
          // Check if both are valid numbers and then if the item value includes the filter value (as string for partial match)
          return !isNaN(numItemValue) && !isNaN(filterNumValue) && String(numItemValue).includes(String(filterNumValue));
        } else {
          // Default text/string filtering (case-insensitive)
          return String(itemValue).toLowerCase().includes(String(filterValue).toLowerCase());
        }
      });
    });

    // Apply sorting
    if (sortField) {
      result.sort((a, b) => {
        const aValue = a[sortField];
        const bValue = b[sortField];
        const sortColumnDefinition = columns.find(col => col.key === sortField);

        // Handle date sorting
        if (sortColumnDefinition?.filterType === 'date') { // Using filterType for sorting as well
          const dateA = new Date(aValue);
          const dateB = new Date(bValue);
          if (isNaN(dateA.getTime()) || isNaN(dateB.getTime())) {
            // Handle invalid dates for sorting, push them to end or beginning
            if (isNaN(dateA.getTime()) && isNaN(dateB.getTime())) return 0;
            if (isNaN(dateA.getTime())) return sortAsc ? 1 : -1; // Invalid A goes to end if asc, beginning if desc
            if (isNaN(dateB.getTime())) return sortAsc ? -1 : 1; // Invalid B goes to end if asc, beginning if desc
          }
          return sortAsc ? dateA.getTime() - dateB.getTime() : dateB.getTime() - dateA.getTime();
        }

        // Handle number sorting
        if (typeof aValue === 'number' && typeof bValue === 'number') {
          return sortAsc ? aValue - bValue : bValue - aValue;
        }

        // Default string sorting (case-insensitive)
        const stringA = String(aValue || '').toLowerCase();
        const stringB = String(bValue || '').toLowerCase();
        return sortAsc ? stringA.localeCompare(stringB) : stringB.localeCompare(stringA);
      });
    }

    return result;
  }, [data, columns, localColumnFilters, sortField, sortAsc]);

  // Update parent's columnFilters when local filters change (e.g., when clearing individual filters)
  useEffect(() => {
    setColumnFilters(localColumnFilters);
  }, [localColumnFilters, setColumnFilters]);


  const totalPages = Math.ceil(filteredAndSortedData.length / pageSize);
  const paginatedData = useMemo(() => {
    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return filteredAndSortedData.slice(startIndex, endIndex);
  }, [filteredAndSortedData, page, pageSize]);

  // Toggle sort direction for a given field
  const toggleSort = (field) => {
    if (sortField === field) {
      setSortAsc(prev => !prev);
    } else {
      setSortField(field);
      setSortAsc(true); // Default to ascending when changing sort field
    }
    setPage(1); // Reset page on sort change
  };

  // Generate pagination range (e.g., 1 2 3 ... 10)
  const getPaginationRange = (current, total) => {
    const range = [];
    if (total <= 5) {
      for (let i = 1; i <= total; i++) range.push(i);
    } else {
      if (current <= 3) {
        range.push(1, 2, 3, 4, '...', total);
      } else if (current >= total - 2) {
        range.push(1, '...', total - 3, total - 2, total - 1, total);
      } else {
        range.push(1, '...', current - 1, current, current + 1, '...', total);
      }
    }
    return range;
  };

  // Capitalize string utility (can be moved to a utils file if common)
  const capitalize = (str) => {
    if (!str) return '';
    return String(str)
      .replace(/_/g, ' ')
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  return (
    <>
      <style>
        {`
        /* Import Poppins font from Google Fonts */
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap');
        
        /* Define CSS variables (assuming these are defined in a parent stylesheet or a separate CSS file like the user had) */
        :root {
          --primary-600: #4f46e5;
          --primary-700: #4338ca;
          --primary-50: #eef2ff;
          --primary-100: #e0e7ff;
          --primary-200: #c7d2fe;
          --primary-300: #a5b4fc;
        
          --gray-50: #f9fafb;
          --gray-100: #f3f4f6;
          --gray-200: #e5e7eb;
          --gray-300: #d1d5db;
          --gray-400: #9ca3af;
          --gray-500: #6b7280;
          --gray-600: #4b5563;
          --gray-700: #374151;
          --gray-800: #1f2937;
          --gray-900: #111827;
        
          --success-500: #10b981;
          --success-600: #059669;
          --warning-500: #f59e0b;
          --error-500: #ef4444;
          --error-600: #dc2626;
        
          /* Spacing */
          --spacing-xs: 0.25rem;
          --spacing-sm: 0.5rem;
          --spacing-md: 1rem;
          --spacing-lg: 1.5rem;
          --spacing-xl: 2rem;
          --spacing-2xl: 3rem;
          --spacing-3xl: 4rem;
        
          /* Border Radius */
          --radius-sm: 0.375rem;
          --radius-md: 0.5rem;
          --radius-lg: 0.75rem;
          --radius-xl: 1rem;
          --radius-2xl: 1.25rem;
        
          /* Shadows */
          --shadow-sm: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1);
          --shadow-md: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1);
          --shadow-lg: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1);
          --shadow-xl: 0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1);
          --shadow-2xl: 0 25px 50px -12px rgb(0 0 0 / 0.25);
        }
        
        /* Apply Poppins to body for general text */
        body {
          font-family: 'Poppins', sans-serif;
        }

        /* TableComponent.css */

        .table-component-container {
          display: flex;
          flex-direction: column;
          height: 100%;
        }
        
        .table-container {
          border-radius: var(--radius-lg);
          border: 1px solid var(--gray-200);
          box-shadow: var(--shadow-lg);
          background: white;
          flex: 1;
          overflow: auto;
          max-height: 400px;
          margin-top: var(--spacing-xs);
        }
        
        .table-container::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        
        .table-container::-webkit-scrollbar-track {
          background: var(--gray-100);
        }
        
        .table-container::-webkit-scrollbar-thumb {
          background: var(--gray-300);
          border-radius: 4px;
        }
        
        .table-container::-webkit-scrollbar-thumb:hover {
          background: var(--gray-400);
        }
        
        .queue-table {
          width: 100%;
          border-collapse: collapse;
          background: white;
          font-size: 0.8rem;
        }
        
        .queue-table thead {
          background: linear-gradient(135deg, var(--gray-50), var(--gray-100));
          position: sticky;
          top: 0;
          z-index: 10;
        }
        
        .queue-table th {
          padding: 0.8rem 0.5rem;
          text-align: left;
          font-weight: 600;
          color: var(--gray-700);
          text-transform: uppercase;
          font-size: 0.7rem;
          letter-spacing: 0.05em;
          border-bottom: 2px solid var(--gray-200);
          cursor: pointer;
          user-select: none;
          transition: all 0.2s ease;
          position: relative;
          white-space: nowrap;
          min-width: 120px; /* ADDED: Ensure a minimum width for columns */
        }
        
        .queue-table th:hover {
          background: linear-gradient(135deg, var(--gray-100), var(--gray-200));
        }
        
        .queue-table th::after {
          content: '';
          position: absolute;
          bottom: 0;
          left: 0;
          right: 0;
          height: 2px;
          background: var(--primary-600);
          transform: scaleX(0);
          transition: transform 0.3s ease;
        }
        
        .queue-table th:hover::after {
          transform: scaleX(1);
        }
        
        .queue-table th,
        .queue-table td {
          border: 1px solid var(--gray-200);
        }
        
        .queue-table {
          border: 1px solid var(--gray-300);
        }
        
        .queue-table td {
          padding: 0.8rem 0.5rem;
          border-bottom: 1px solid var(--gray-200);
          color: var(--gray-700);
          vertical-align: middle;
        }
        
        .queue-table tbody tr {
          transition: all 0.2s ease;
          position: relative;
        }
        
        .queue-table tbody tr:hover {
          background: linear-gradient(
            135deg,
            var(--primary-50),
            rgba(79, 70, 229, 0.02)
          );
        }
        
        .queue-table tbody tr:nth-child(even) {
          background: rgba(249, 250, 251, 0.5);
        }
        
        .queue-table .th-content {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 5px;
          width: 100%;
        }
        
        .queue-table .th-content > div:first-child {
          display: flex;
          align-items: center;
          gap: 0.4rem;
          justify-content: space-between;
          width: 100%;
        }
        
        .queue-table .th-content .column-filter-row {
          display: flex;
          align-items: center;
          position: relative;
          width: 100%;
        }
        
        /* UPDATED: Combined input styles to ensure padding is correctly applied for all types */
        .queue-table .th-content .column-filter-row input,
        .queue-table .th-content .column-filter-row select {
          width: 100%;
          padding: 0.4rem 0.6rem; /* Adjusted padding to be consistent */
          border: 1px solid var(--gray-300);
          border-radius: var(--radius-sm);
          font-size: 0.75rem;
          background-color: white;
          color: var(--gray-700);
          transition:
            border-color 0.2s ease,
            box-shadow 0.2s ease;
          box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.06);
          font-family: 'Poppins', sans-serif;
          box-sizing: border-box; /* ADDED: Ensures padding and border are included in the element's total width */
        }

        /* UPDATED: Specific padding for inputs with a clear button */
        .queue-table .th-content .column-filter-row .has-clear-btn input {
            padding-right: 25px; /* Pushed the text to the left to make room for the clear button */
        }
        
        .text-filter-wrapper,
        .date-filter-wrapper {
          position: relative;
          width: 100%;
        }
        
        .clear-filter-btn {
          position: absolute;
          top: 50%;
          right: 5px;
          transform: translateY(-50%);
          background: none;
          border: none;
          cursor: pointer;
          color: var(--gray-400);
          padding: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: color 0.2s ease;
          z-index: 10;
        }
        
        .clear-filter-btn:hover {
          color: var(--gray-600);
        }
        
        .queue-table .th-content .column-filter-row input::placeholder {
          font-family: 'Poppins', sans-serif;
          color: var(--gray-400);
        }
        
        .queue-table .th-content .column-filter-row input::-webkit-input-placeholder {
          font-family: 'Poppins', sans-serif;
          color: var(--gray-400);
        }
        
        .queue-table .th-content .column-filter-row input:-ms-input-placeholder {
          font-family: 'Poppins', sans-serif;
          color: var(--gray-400);
        }
        
        .queue-table .th-content .column-filter-row input::-ms-input-placeholder {
          font-family: 'Poppins', sans-serif;
          color: var(--gray-400);
        }
        
        .queue-table .th-content .column-filter-row input:focus,
        .queue-table .th-content .column-filter-row select:focus {
          outline: none;
          border-color: var(--primary-600);
          box-shadow:
            0 0 0 2px rgba(79, 70, 229, 0.1),
            inset 0 1px 2px rgba(0, 0, 0, 0.06);
        }
        
        .queue-table .th-content .column-filter-row .lucide {
          position: absolute;
          left: 8px;
          color: var(--gray-400);
          font-size: 14px;
        }
        
        .pagination {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: var(--spacing-sm);
          margin-top: var(--spacing-xs);
          padding: var(--spacing-xs);
          flex-shrink: 0;
        }
        
        .pagination button {
          background: white;
          color: var(--gray-700);
          border: 1px solid var(--gray-300);
          padding: 0.625rem 0.875rem;
          font-size: 0.875rem;
          font-weight: 500;
          border-radius: var(--radius-md);
          cursor: pointer;
          min-width: 44px;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          position: relative;
          overflow: hidden;
        }
        
        .pagination button::before {
          content: '';
          position: absolute;
          top: 0;
          left: -100%;
          width: 100%;
          height: 100%;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(79, 70, 229, 0.1),
            transparent
          );
          transition: left 0.5s;
        }
        
        .pagination button:hover:not(:disabled) {
          background: var(--primary-50);
          border-color: var(--primary-300);
          color: var(--primary-700);
          transform: translateY(-1px);
          box-shadow: var(--shadow-sm);
        }
        
        .pagination button:hover:not(:disabled)::before {
          left: 100%;
        }
        
        .pagination .page-btn.active {
          background: linear-gradient(135deg, var(--primary-600), var(--primary-700));
          color: white;
          border-color: var(--primary-600);
          box-shadow: var(--shadow-md);
        }
        
        .pagination button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          transform: none;
        }
        
        @media (max-width: 768px) {
          .table-container {
            max-height: 300px;
          }
        
          .queue-table {
            min-width: 900px;
          }
        }
        
        @media (max-width: 480px) {
          .queue-table {
            min-width: 700px;
          }
        
          .queue-table th,
          .queue-table td {
            padding: 0.6rem 0.4rem;
          }
        
          .pagination button {
            padding: 0.5rem 0.6rem;
            min-width: 38px;
          }
        }
        
        @media print {
          .table-component-container {
            box-shadow: none;
            border: 1px solid var(--gray-300);
          }
        
          .pagination {
            display: none;
          }
        
          .table-container {
            max-height: none;
            overflow: visible;
          }
        }
        `}
      </style>
      <div className="table-component-container">
        <div className="table-container">
          <table className="queue-table">
            <thead>
              <tr>
                {columns.map(col => (
                  <th key={col.key} style={{ width: col.width || 'auto' }}>
                    <div className="th-content">
                      {col.sortable ? (
                        <div className="sortable-header" onClick={() => toggleSort(col.key)}>
                          {col.header} {sortField === col.key ? (sortAsc ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronDown size={14} style={{ opacity: 0.3 }} />}
                        </div>
                      ) : (
                        <div>{col.header}</div>
                      )}
                      {col.filterable && (
                        <div className="column-filter-row">
                          {col.filterType === 'select' ? (
                            <select
                              value={localColumnFilters[col.key] || ''}
                              onChange={e => handleFilterChange(col.key, e.target.value)}
                              onClick={e => e.stopPropagation()}
                              className="filter-select"
                            >
                              <option value="">All</option>
                              {col.filterOptions && col.filterOptions().map(option => (
                                <option key={option} value={option}>{capitalize(option)}</option>
                              ))}
                            </select>
                          ) : col.filterType === 'date' ? (
                            <div className="date-filter-wrapper has-clear-btn">
                              <input
                                type="date"
                                value={localColumnFilters[col.key] || ''}
                                onChange={(e) => handleFilterChange(col.key, e.target.value)}
                                onClick={e => e.stopPropagation()}
                                className="filter-input"
                              />
                              {localColumnFilters[col.key] && (
                                <button
                                  className="clear-filter-btn"
                                  onClick={(e) => { e.stopPropagation(); handleFilterChange(col.key, ''); }}
                                >
                                  <X size={12} />
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="text-filter-wrapper has-clear-btn">
                              <input
                                type={col.filterType || 'text'}
                                placeholder={`Filter ${capitalize(col.key)}...`}
                                value={localColumnFilters[col.key] || ''}
                                onChange={e => handleFilterChange(col.key, e.target.value)}
                                onClick={e => e.stopPropagation()}
                                className="filter-input"
                              />
                              {localColumnFilters[col.key] && (
                                <button
                                  className="clear-filter-btn"
                                  onClick={(e) => { e.stopPropagation(); handleFilterChange(col.key, ''); }}
                                >
                                  <X size={12} />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginatedData.length > 0 ? (
                paginatedData.map((item, index) => (
                  <tr key={item.id || index} onClick={() => onRowClick && onRowClick(item)}>
                    {columns.map(col => (
                      <td key={col.key}>
                        {col.render ? col.render(item, index, page) : item[col.key]}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={columns.length + 1} style={{ textAlign: 'center', padding: '20px', color: 'var(--gray-500)' }}>
                    {emptyMessage}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            ‹
          </button>
          {getPaginationRange(page, totalPages).map((pg, i) => (
            <button
              key={i}
              disabled={pg === '...'}
              className={`page-btn ${pg === page ? 'active' : ''}`}
              onClick={() => typeof pg === 'number' && setPage(pg)}
            >
              {pg}
            </button>
          ))}
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages || filteredAndSortedData.length === 0}
          >
            ›
          </button>
        </div>
      </div>
    </>
  );
};

export default TableComponent;
