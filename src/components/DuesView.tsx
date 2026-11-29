import React, { useState } from 'react';
import { Customer } from '../types';
import {
  toBengaliNum,
  isCustomerPaidThisMonth,
  toEnglishNum,
} from '../utils/bengali';
import { CustomerCard } from './CustomerCard';
import { DateFilterModal } from './DateFilterModal';

interface DuesViewProps {
  customers: Customer[];
  onSelectCustomer: (c: Customer) => void;
  onCopyText: (text: string, label: string) => void;
  availableDates: number[];
}

export const DuesView: React.FC<DuesViewProps> = ({
  customers,
  onSelectCustomer,
  onCopyText,
  availableDates,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>('All');
  const [isDateModalOpen, setIsDateModalOpen] = useState<boolean>(false);

  const unpaidCustomers = customers.filter((c) => !isCustomerPaidThisMonth(c));

  const filteredUnpaid = unpaidCustomers.filter((c) => {
    if (selectedDate === 'All') return true;
    return toEnglishNum(String(c.dueDate || '')).trim() === selectedDate;
  });

  const unpaidAvailableDates = availableDates.filter((d) =>
    unpaidCustomers.some((c) => toEnglishNum(String(c.dueDate || '')).trim() === String(d))
  );

  return (
    <div style={{ paddingBottom: '112px' }}>
      {/* Clean Material You Tonal Hero Card (Summary Copy button removed per user request) */}
      <div
        className="md3-card"
        style={{
          backgroundColor: 'var(--md-sys-color-warning-container)',
          border: 'none',
          marginBottom: '18px',
          padding: '22px 20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--md-sys-color-on-warning-container)' }}>
              বকেয়া বিলের খাতা
            </div>
            <div
              style={{
                fontSize: '30px',
                fontWeight: 800,
                color: 'var(--md-sys-color-on-warning-container)',
                marginTop: '2px',
                lineHeight: 1.2,
              }}
              className="tabular"
            >
              {toBengaliNum(unpaidCustomers.length)} জন বকেয়া
            </div>
          </div>

          {/* Modern Date Filter Trigger Pill */}
          <button
            type="button"
            onClick={() => setIsDateModalOpen(true)}
            style={{
              height: '44px',
              padding: '0 16px',
              borderRadius: '9999px',
              border: 'none',
              backgroundColor: 'var(--md-sys-color-surface-container)',
              color: 'var(--md-sys-color-on-surface)',
              fontSize: '13.5px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              boxShadow: 'var(--md-elevation-1)',
              flexShrink: 0,
            }}
          >
            <span>🗓️ {selectedDate === 'All' ? 'সব তারিখ' : `${toBengaliNum(selectedDate)} তারিখ`}</span>
            <span style={{ fontSize: '11px', opacity: 0.8 }}>▼</span>
          </button>
        </div>
      </div>

      {/* Horizontal Date Filter Chips */}
      <div className="md3-chip-bar" style={{ marginBottom: '16px' }}>
        <button
          type="button"
          className={`md3-chip ${selectedDate === 'All' ? 'active' : ''}`}
          onClick={() => setSelectedDate('All')}
        >
          সব তারিখ ({toBengaliNum(unpaidCustomers.length)})
        </button>

        {unpaidAvailableDates.map((d) => {
          const countForDate = unpaidCustomers.filter(
            (c) => toEnglishNum(String(c.dueDate || '')).trim() === String(d)
          ).length;
          return (
            <button
              key={d}
              type="button"
              className={`md3-chip ${selectedDate === String(d) ? 'active' : ''}`}
              onClick={() => setSelectedDate(String(d))}
            >
              {toBengaliNum(d)} তারিখ ({toBengaliNum(countForDate)})
            </button>
          );
        })}
      </div>

      {filteredUnpaid.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '50px 20px',
            backgroundColor: 'var(--md-sys-color-surface-container)',
            borderRadius: 'var(--md-shape-corner-lg)',
            border: '1px solid var(--md-sys-color-outline-variant)',
            color: 'var(--md-sys-color-on-surface-variant)',
          }}
        >
          <div style={{ fontSize: '46px', marginBottom: '12px' }}>🎉</div>
          <div style={{ fontSize: '19px', fontWeight: 800, color: 'var(--md-sys-color-success)' }}>
            আলহামদুলিল্লাহ! কোনো বকেয়া বিল নেই
          </div>
          <p style={{ fontSize: '14.5px', margin: '8px 0 0', color: 'var(--md-sys-color-on-surface-variant)' }}>
            এই তালিকার সকল গ্রাহকের বিল পরিশোধ সম্পন্ন হয়েছে।
          </p>
        </div>
      ) : (
        filteredUnpaid.map((customer, index) => (
          <CustomerCard
            key={customer.id}
            customer={customer}
            index={index}
            onSelect={onSelectCustomer}
            onCopyText={onCopyText}
          />
        ))
      )}

      {/* Modern Date Filter Sheet */}
      <DateFilterModal
        isOpen={isDateModalOpen}
        onClose={() => setIsDateModalOpen(false)}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        availableDates={unpaidAvailableDates}
        customers={unpaidCustomers}
      />
    </div>
  );
};
