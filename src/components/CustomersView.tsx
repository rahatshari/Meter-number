import React, { useRef, useState } from 'react';
import { Customer, StatusFilter } from '../types';
import { toBengaliNum } from '../utils/bengali';
import { CustomerCard } from './CustomerCard';
import { DateFilterModal } from './DateFilterModal';

interface CustomersViewProps {
  customers: Customer[];
  filteredCustomers: Customer[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (s: StatusFilter) => void;
  dateFilter: string;
  onDateFilterChange: (d: string) => void;
  availableDates: number[];
  onSelectCustomer: (c: Customer) => void;
  onCopyText: (text: string, label: string) => void;
  onAddCustomer: () => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  customers,
  filteredCustomers,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  dateFilter,
  onDateFilterChange,
  availableDates,
  onSelectCustomer,
  onCopyText,
  onAddCustomer,
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isDateModalOpen, setIsDateModalOpen] = useState(false);

  return (
    <div style={{ paddingBottom: '112px' }}>
      {/* Material You Large Pill Search Bar */}
      <div
        style={{
          position: 'relative',
          marginBottom: '14px',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: '18px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--md-sys-color-on-surface-variant)',
            display: 'flex',
            alignItems: 'center',
            pointerEvents: 'none',
          }}
        >
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </div>

        <input
          ref={searchInputRef}
          type="text"
          className="md3-input"
          style={{
            height: '56px',
            paddingLeft: '50px',
            paddingRight: searchQuery ? '48px' : '20px',
            borderRadius: '9999px',
            backgroundColor: 'var(--md-sys-color-surface-container-high)',
            border: '1.5px solid transparent',
            fontSize: '16px',
            fontWeight: 500,
          }}
          placeholder="নাম, মোবাইল, SMS বা ঠিকানা দিয়ে খুঁজুন..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />

        {searchQuery && (
          <button
            type="button"
            style={{
              position: 'absolute',
              right: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              backgroundColor: 'var(--md-sys-color-surface-container-highest)',
              color: 'var(--md-sys-color-on-surface)',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '14px',
              fontWeight: 700,
            }}
            onClick={() => {
              onSearchChange('');
              searchInputRef.current?.focus();
            }}
            aria-label="ক্লিয়ার"
          >
            ✕
          </button>
        )}
      </div>

      {/* Material You Pill Filter Chips Row */}
      <div className="md3-chip-bar" style={{ marginBottom: '16px' }}>
        <button
          type="button"
          className={`md3-chip ${statusFilter === 'All' ? 'active' : ''}`}
          onClick={() => onStatusFilterChange('All')}
        >
          সব গ্রাহক
        </button>

        <button
          type="button"
          className={`md3-chip ${statusFilter === 'Unpaid' ? 'active' : ''}`}
          onClick={() => onStatusFilterChange('Unpaid')}
        >
          বাকি আছে
        </button>

        <button
          type="button"
          className={`md3-chip ${statusFilter === 'Paid' ? 'active' : ''}`}
          onClick={() => onStatusFilterChange('Paid')}
        >
          পরিশোধিত
        </button>

        {/* Modern Material You Date Picker Trigger Chip */}
        <button
          type="button"
          className={`md3-chip ${dateFilter !== 'All' ? 'active' : ''}`}
          onClick={() => setIsDateModalOpen(true)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
            <rect x="3" y="4" width="18" height="18" rx="3" ry="3" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          <span>
            {dateFilter === 'All' ? 'সব তারিখ' : `${toBengaliNum(dateFilter)} তারিখ`}
          </span>
          <span style={{ fontSize: '11px', opacity: 0.85 }}>▼</span>
        </button>
      </div>

      {/* Stats Counter Pill */}
      <div style={{ textAlign: 'center', marginBottom: '16px' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '7px 18px',
            borderRadius: '9999px',
            backgroundColor: 'var(--md-sys-color-primary-container)',
            fontSize: '13.5px',
            fontWeight: 700,
            color: 'var(--md-sys-color-on-primary-container)',
          }}
        >
          <span>মোট: {toBengaliNum(filteredCustomers.length)} জন</span>
          {dateFilter !== 'All' && <span>· {toBengaliNum(dateFilter)} তারিখ</span>}
        </span>
      </div>

      {/* Customer List / Empty State */}
      {filteredCustomers.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '44px 20px',
            backgroundColor: 'var(--md-sys-color-surface-container)',
            borderRadius: 'var(--md-shape-corner-lg)',
            border: '1px solid var(--md-sys-color-outline-variant)',
            color: 'var(--md-sys-color-on-surface-variant)',
          }}
        >
          <div style={{ fontSize: '42px', marginBottom: '10px' }}>🔍</div>
          <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--md-sys-color-on-surface)' }}>
            কোনো গ্রাহক পাওয়া যায়নি
          </div>
          <p style={{ fontSize: '14px', margin: '6px 0 18px', color: 'var(--md-sys-color-on-surface-variant)' }}>
            অনুসন্ধান কীওয়ার্ড পরিবর্তন করুন অথবা নতুন গ্রাহক যোগ করুন।
          </p>
          <button
            type="button"
            className="md3-btn-filled"
            style={{ width: 'auto', padding: '12px 24px' }}
            onClick={onAddCustomer}
          >
            + নতুন গ্রাহক যোগ করুন
          </button>
        </div>
      ) : (
        filteredCustomers.map((customer, index) => (
          <CustomerCard
            key={customer.id}
            customer={customer}
            index={index}
            onSelect={onSelectCustomer}
            onCopyText={onCopyText}
          />
        ))
      )}

      {/* Modern Material You Date Picker Popup */}
      <DateFilterModal
        isOpen={isDateModalOpen}
        onClose={() => setIsDateModalOpen(false)}
        selectedDate={dateFilter}
        onSelectDate={onDateFilterChange}
        availableDates={availableDates}
        customers={customers}
      />
    </div>
  );
};
