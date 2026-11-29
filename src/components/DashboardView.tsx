import React from 'react';
import { Customer } from '../types';
import {
  toBengaliNum,
  isCustomerPaidThisMonth,
  isCustomerDueTodayOrOverdue,
} from '../utils/bengali';
import { CustomerCard } from './CustomerCard';
import { AppUpdateInfo, cleanChangelogItems } from '../utils/appUpdater';

interface DashboardViewProps {
  customers: Customer[];
  onNavigateToTab: (tab: 'customers' | 'dues' | 'settings') => void;
  onAddCustomer: () => void;
  onSelectCustomer: (c: Customer) => void;
  onCopyText: (text: string, label: string) => void;
  updateInfo: AppUpdateInfo;
  onOpenUpdateModal: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  customers,
  onNavigateToTab,
  onAddCustomer,
  onSelectCustomer,
  onCopyText,
  updateInfo,
  onOpenUpdateModal,
}) => {
  const totalCustomers = customers.length;
  const paidCustomers = customers.filter((c) => isCustomerPaidThisMonth(c)).length;
  const unpaidCustomers = totalCustomers - paidCustomers;
  const dueTodayOrOverdue = customers.filter((c) => isCustomerDueTodayOrOverdue(c)).length;

  const paidPercentage = totalCustomers > 0 ? Math.round((paidCustomers / totalCustomers) * 100) : 0;

  const recentCustomers = customers.slice(0, 4);
  const cleanChanges = cleanChangelogItems(updateInfo.releaseNotes);

  return (
    <div style={{ paddingBottom: '112px' }}>
      {/* In-App APK Update Notification Banner (only when a new release exists) */}
      {updateInfo.hasUpdate && (
        <div
          style={{
            backgroundColor: 'var(--md-sys-color-primary-container)',
            borderRadius: 'var(--md-shape-corner-lg)',
            padding: '16px 18px',
            marginBottom: '18px',
            boxShadow: 'var(--md-elevation-1)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              marginBottom: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
              <img
                src="./icon.png"
                alt="APK"
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '14px',
                  flexShrink: 0,
                  boxShadow: 'var(--md-elevation-1)',
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: '15px',
                    fontWeight: 800,
                    color: 'var(--md-sys-color-on-primary-container)',
                  }}
                >
                  🎉 নতুন ভার্সন v{toBengaliNum(updateInfo.latestVersion)} এসেছে!
                </div>
                <div
                  style={{
                    fontSize: '12.5px',
                    color: 'var(--md-sys-color-on-primary-container)',
                    opacity: 0.88,
                  }}
                >
                  সরাসরি অ্যাপের ভেতর আপডেট করুন
                </div>
              </div>
            </div>
            <button
              type="button"
              className="md3-btn-filled"
              style={{
                width: 'auto',
                minHeight: '42px',
                padding: '8px 16px',
                fontSize: '13px',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
              onClick={onOpenUpdateModal}
            >
              আপডেট
            </button>
          </div>

          <div
            onClick={onOpenUpdateModal}
            style={{
              cursor: 'pointer',
              backgroundColor: 'var(--md-sys-color-soft-overlay)',
              padding: '8px 12px',
              borderRadius: '14px',
              fontSize: '12.5px',
              color: 'var(--md-sys-color-on-primary-container)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
            }}
          >
            <div className="truncate">
              📋{' '}
              {(cleanChanges.length > 0 ? cleanChanges.join(' · ') : updateInfo.releaseNotes).slice(
                0,
                90
              )}
            </div>
            <span style={{ fontWeight: 700, flexShrink: 0 }}>দেখুন →</span>
          </div>
        </div>
      )}

      {/* Material You Expressive 2x2 KPI Tonal Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: '14px',
          marginBottom: '20px',
        }}
      >
        {/* Card 1: মোট গ্রাহক */}
        <div
          className="md3-card md3-card-interactive"
          onClick={() => onNavigateToTab('customers')}
          style={{
            margin: 0,
            padding: '20px 18px',
            backgroundColor: 'var(--md-sys-color-primary-container)',
            border: 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--md-sys-color-on-primary-container)' }}>
              মোট গ্রাহক
            </span>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '14px',
                background: 'var(--md-sys-color-primary)',
                color: 'var(--md-sys-color-on-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
          </div>
          <div style={{ fontSize: '32px', fontWeight: 800, color: 'var(--md-sys-color-on-primary-container)', lineHeight: 1.15 }} className="tabular">
            {toBengaliNum(totalCustomers)}{' '}
            <span style={{ fontSize: '15px', fontWeight: 600 }}>জন</span>
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--md-sys-color-on-primary-container)', opacity: 0.8, marginTop: '6px', fontWeight: 600 }}>
            সকল নিবন্ধিত গ্রাহক
          </div>
        </div>

        {/* Card 2: বিল পরিশোধিত */}
        <div
          className="md3-card md3-card-interactive"
          onClick={() => onNavigateToTab('customers')}
          style={{
            margin: 0,
            padding: '20px 18px',
            backgroundColor: 'var(--md-sys-color-success-container)',
            border: 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--md-sys-color-on-success-container)' }}>
              বিল পরিশোধিত
            </span>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '14px',
                background: 'var(--md-sys-color-success)',
                color: 'var(--md-sys-color-on-success)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
          </div>
          <div style={{ fontSize: '32px', fontWeight: 800, color: 'var(--md-sys-color-on-success-container)', lineHeight: 1.15 }} className="tabular">
            {toBengaliNum(paidCustomers)}{' '}
            <span style={{ fontSize: '15px', fontWeight: 600 }}>জন</span>
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--md-sys-color-on-success-container)', opacity: 0.85, marginTop: '6px', fontWeight: 600 }}>
            {toBengaliNum(paidPercentage)}% পরিশোধ সম্পন্ন
          </div>
        </div>

        {/* Card 3: বিল বকেয়া */}
        <div
          className="md3-card md3-card-interactive"
          onClick={() => onNavigateToTab('dues')}
          style={{
            margin: 0,
            padding: '20px 18px',
            backgroundColor: 'var(--md-sys-color-warning-container)',
            border: 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--md-sys-color-on-warning-container)' }}>
              বিল বকেয়া
            </span>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '14px',
                background: 'var(--md-sys-color-warning)',
                color: 'var(--md-sys-color-on-warning)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
          </div>
          <div style={{ fontSize: '32px', fontWeight: 800, color: 'var(--md-sys-color-on-warning-container)', lineHeight: 1.15 }} className="tabular">
            {toBengaliNum(unpaidCustomers)}{' '}
            <span style={{ fontSize: '15px', fontWeight: 600 }}>জন</span>
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--md-sys-color-on-warning-container)', opacity: 0.85, marginTop: '6px', fontWeight: 600 }}>
            পরিশোধ বাকি আছে
          </div>
        </div>

        {/* Card 4: জরুরি বকেয়া */}
        <div
          className="md3-card md3-card-interactive"
          onClick={() => onNavigateToTab('dues')}
          style={{
            margin: 0,
            padding: '20px 18px',
            backgroundColor: 'var(--md-sys-color-error-container)',
            border: 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--md-sys-color-on-error-container)' }}>
              জরুরি বকেয়া
            </span>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '14px',
                background: 'var(--md-sys-color-error)',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
          </div>
          <div style={{ fontSize: '32px', fontWeight: 800, color: 'var(--md-sys-color-on-error-container)', lineHeight: 1.15 }} className="tabular">
            {toBengaliNum(dueTodayOrOverdue)}{' '}
            <span style={{ fontSize: '15px', fontWeight: 600 }}>জন</span>
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--md-sys-color-on-error-container)', opacity: 0.85, marginTop: '6px', fontWeight: 600 }}>
            লাস্ট ডেট অতিক্রান্ত
          </div>
        </div>
      </div>

      {/* Overdue Urgent Alert Banner */}
      {dueTodayOrOverdue > 0 && (
        <div
          style={{
            backgroundColor: 'var(--md-sys-color-error-container)',
            borderRadius: 'var(--md-shape-corner-lg)',
            padding: '16px 18px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <span style={{ fontSize: '22px' }}>⚠️</span>
            <div style={{ fontSize: '14px', color: 'var(--md-sys-color-on-error-container)', lineHeight: 1.45, fontWeight: 600 }}>
              <strong>{toBengaliNum(dueTodayOrOverdue)} জন</strong> গ্রাহকের বিলের শেষ তারিখ অতিক্রান্ত হয়েছে!
            </div>
          </div>
          <button
            type="button"
            className="md3-btn-filled"
            style={{
              backgroundColor: 'var(--md-sys-color-error)',
              color: '#FFFFFF',
              padding: '8px 16px',
              minHeight: '42px',
              fontSize: '13px',
              width: 'auto',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
            onClick={() => onNavigateToTab('dues')}
          >
            দেখুন
          </button>
        </div>
      )}

      {/* Material You Large Pill Quick Actions */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '24px' }}>
        <button
          type="button"
          className="md3-btn-filled"
          style={{ minHeight: '54px', fontSize: '15px' }}
          onClick={onAddCustomer}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          নতুন গ্রাহক
        </button>

        <button
          type="button"
          className="md3-btn-tonal"
          style={{ minHeight: '54px', fontSize: '15px' }}
          onClick={() => onNavigateToTab('dues')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          বকেয়া খাতা
        </button>
      </div>

      {/* Recent Customers Section */}
      <div style={{ marginBottom: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <h2 style={{ margin: 0, fontSize: '19px', fontWeight: 800, color: 'var(--md-sys-color-on-surface)' }}>
            সাম্প্রতিক গ্রাহকগণ
          </h2>
          <button
            type="button"
            style={{
              backgroundColor: 'var(--md-sys-color-primary-container)',
              border: 'none',
              borderRadius: '9999px',
              fontSize: '13.5px',
              fontWeight: 700,
              color: 'var(--md-sys-color-on-primary-container)',
              cursor: 'pointer',
              padding: '7px 14px',
            }}
            onClick={() => onNavigateToTab('customers')}
          >
            সব দেখুন ({toBengaliNum(totalCustomers)}) →
          </button>
        </div>

        {recentCustomers.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '38px 20px',
              backgroundColor: 'var(--md-sys-color-surface-container)',
              borderRadius: 'var(--md-shape-corner-lg)',
              border: '1px solid var(--md-sys-color-outline-variant)',
              color: 'var(--md-sys-color-on-surface-variant)',
            }}
          >
            <div style={{ fontSize: '40px', marginBottom: '10px' }}>👤</div>
            <div style={{ fontSize: '16.5px', fontWeight: 700, color: 'var(--md-sys-color-on-surface)' }}>
              কোনো গ্রাহক যোগ করা হয়নি
            </div>
            <p style={{ fontSize: '14px', margin: '6px 0 16px' }}>
              নিচের বাটনে ট্যাপ করে প্রথম গ্রাহক যোগ করুন।
            </p>
            <button
              type="button"
              className="md3-btn-filled"
              style={{ width: 'auto', padding: '12px 24px', fontSize: '15px' }}
              onClick={onAddCustomer}
            >
              + নতুন গ্রাহক যোগ করুন
            </button>
          </div>
        ) : (
          recentCustomers.map((customer, index) => (
            <CustomerCard
              key={customer.id}
              customer={customer}
              index={index}
              onSelect={onSelectCustomer}
              onCopyText={onCopyText}
            />
          ))
        )}
      </div>
    </div>
  );
};
