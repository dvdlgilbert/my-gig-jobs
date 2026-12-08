import React, { useState, useMemo, useRef } from 'react';
import type { Expense, Gig, Language, ReportPeriodType } from '../../types';
import { translations } from '../../translations';
import ArrowLeftIcon from '../icons/ArrowLeftIcon';
import PdfIcon from '../icons/PdfIcon';
import ShareIcon from '../icons/ShareIcon';
import { saveElementAsPdf, shareElementAsPdf } from '../../utils/pdfExport';

interface TaxAnalysisReportProps {
  gigs: Gig[];
  currencySymbol: string;
  currencyCode: string;
  language: Language;
  onBack: () => void;
}

const TaxAnalysisReport: React.FC<TaxAnalysisReportProps> = ({
  gigs,
  currencySymbol,
  currencyCode,
  language,
  onBack,
}) => {
  const currentYear = new Date().getFullYear().toString();
  const [selectedYear, setSelectedYear] = useState<string>(currentYear);
  const [selectedPeriod, setSelectedPeriod] = useState<ReportPeriodType>('annual');
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const printContainerRef = useRef<HTMLDivElement>(null);

  const t = translations[language] || translations.en;

  // Extract unique available years from gigs + current and prior year
  const availableYears = useMemo(() => {
    const yearsSet = new Set<string>([currentYear, (parseInt(currentYear) - 1).toString()]);
    gigs.forEach((g) => {
      if (g.date && g.date.length >= 4) {
        yearsSet.add(g.date.substring(0, 4));
      }
    });
    return Array.from(yearsSet).sort((a, b) => parseInt(b) - parseInt(a));
  }, [gigs, currentYear]);

  // Period label translation helper
  const getPeriodLabel = (period: ReportPeriodType): string => {
    switch (period) {
      case 'annual': return t.annual;
      case 'Q1': return t.quarter1;
      case 'Q2': return t.quarter2;
      case 'Q3': return t.quarter3;
      case 'Q4': return t.quarter4;
      case 'H1': return t.halfYear1;
      case 'H2': return t.halfYear2;
      case '01': return t.monthJan;
      case '02': return t.monthFeb;
      case '03': return t.monthMar;
      case '04': return t.monthApr;
      case '05': return t.monthMay;
      case '06': return t.monthJun;
      case '07': return t.monthJul;
      case '08': return t.monthAug;
      case '09': return t.monthSep;
      case '10': return t.monthOct;
      case '11': return t.monthNov;
      case '12': return t.monthDec;
      default: return period;
    }
  };

  // Compact period label for the left end of the ratio bar
  const getBarPeriodLabel = (period: ReportPeriodType): string => {
    switch (period) {
      case 'annual': return t.annual;
      case 'Q1':
      case 'Q2':
      case 'Q3':
      case 'Q4':
      case 'H1':
      case 'H2':
        return period;
      default:
        return getPeriodLabel(period);
    }
  };

  // Filter gigs by selected year & period
  const matchingGigs = useMemo(() => {
    return gigs.filter((gig) => {
      if (!gig.date) return false;
      const y = gig.date.substring(0, 4);
      if (y !== selectedYear) return false;

      const m = gig.date.substring(5, 7);
      if (selectedPeriod === 'annual') return true;
      if (selectedPeriod === 'Q1') return ['01', '02', '03'].includes(m);
      if (selectedPeriod === 'Q2') return ['04', '05', '06'].includes(m);
      if (selectedPeriod === 'Q3') return ['07', '08', '09'].includes(m);
      if (selectedPeriod === 'Q4') return ['10', '11', '12'].includes(m);
      if (selectedPeriod === 'H1') return ['01', '02', '03', '04', '05', '06'].includes(m);
      if (selectedPeriod === 'H2') return ['07', '08', '09', '10', '11', '12'].includes(m);
      return m === selectedPeriod;
    });
  }, [gigs, selectedYear, selectedPeriod]);

  // Calculate financial figures consistent with Income Statement
  const financials = useMemo(() => {
    let serviceRevenue = 0;
    let costOfServices = 0;
    let salesTaxLiability = 0;

    matchingGigs.forEach((gig) => {
      const labor = gig.jobCost || 0;
      const expenses = (gig.expenses || []).reduce((acc: number, exp: Expense) => acc + (exp.amount || 0), 0);
      const subtotal = labor + expenses;
      const taxRate = gig.taxRate || 0;
      const tax = subtotal * (taxRate / 100);

      serviceRevenue += labor;
      costOfServices += expenses;
      salesTaxLiability += tax;
    });

    const totalIncome = serviceRevenue;
    const netIncome = totalIncome - costOfServices - salesTaxLiability;

    // Bar segment non-negative magnitudes so stacked bar sums to 100% of barTotal
    const netBar = Math.max(0, netIncome);
    const taxBar = Math.max(0, salesTaxLiability);
    const expBar = Math.max(0, costOfServices);
    const barTotal = netBar + taxBar + expBar;

    const netPct = barTotal > 0 ? (netBar / barTotal) * 100 : 0;
    const taxPct = barTotal > 0 ? (taxBar / barTotal) * 100 : 0;
    const expPct = barTotal > 0 ? (expBar / barTotal) * 100 : 0;

    return {
      totalIncome,
      netIncome,
      taxes: salesTaxLiability,
      expenses: costOfServices,
      barTotal,
      netPct,
      taxPct,
      expPct,
    };
  }, [matchingGigs]);

  const handleSavePdf = async () => {
    if (!printContainerRef.current) return;
    setIsExporting(true);
    setExportMessage(t.generatingPdf);
    try {
      const filename = `MyGiGs-Tax-Analysis-${selectedYear}-${selectedPeriod}.pdf`;
      await saveElementAsPdf(printContainerRef.current, filename);
      setExportMessage(t.pdfDownloaded);
      setTimeout(() => setExportMessage(null), 3000);
    } catch (err) {
      console.error(err);
      setExportMessage('Error saving PDF');
      setTimeout(() => setExportMessage(null), 3000);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSharePdf = async () => {
    if (!printContainerRef.current) return;
    setIsExporting(true);
    setExportMessage(t.generatingPdf);
    try {
      const filename = `MyGiGs-Tax-Analysis-${selectedYear}-${selectedPeriod}.pdf`;
      const title = `${t.taxAnalysisReport} - ${selectedYear} ${getPeriodLabel(selectedPeriod)}`;
      const result = await shareElementAsPdf(printContainerRef.current, filename, title);
      if (result === 'shared') {
        setExportMessage(t.pdfShared);
      } else {
        setExportMessage(t.pdfDownloaded);
      }
      setTimeout(() => setExportMessage(null), 3000);
    } catch (err) {
      console.error(err);
      setExportMessage('Error sharing PDF');
      setTimeout(() => setExportMessage(null), 3000);
    } finally {
      setIsExporting(false);
    }
  };

  // Segment center positions along the 0..100% axis
  const netCenterPct = financials.netPct / 2;
  const taxCenterPct = financials.netPct + financials.taxPct / 2;
  const expCenterPct = financials.netPct + financials.taxPct + financials.expPct / 2;

  // Determine whether the two top labels (Net and Exp) are close enough to need vertical staggering
  const isTopCrowded = financials.barTotal > 0 && Math.abs(expCenterPct - netCenterPct) < 28;

  // Smart horizontal alignment helper so labels stay inside 0..100% bounds
  const getPositionedStyle = (centerPct: number): React.CSSProperties => {
    if (centerPct <= 14) {
      return { left: '0%', transform: 'translateX(0%)' };
    }
    if (centerPct >= 86) {
      return { right: '0%', transform: 'translateX(0%)' };
    }
    return { left: `${centerPct}%`, transform: 'translateX(-50%)' };
  };

  const formatAmountWithCode = (val: number) => {
    const absStr = `${currencySymbol}${Math.abs(val).toFixed(2)}`;
    const signed = val < 0 ? `-${absStr}` : absStr;
    return `${signed} ${currencyCode}`;
  };

  const formatAxisTick = (val: number) => {
    if (val === 0) return `${currencySymbol}0`;
    if (val === financials.barTotal) return `${currencySymbol}${val.toFixed(2)}`;
    return financials.barTotal >= 100
      ? `${currencySymbol}${Math.round(val)}`
      : `${currencySymbol}${val.toFixed(2)}`;
  };

  const axisTicks = financials.barTotal > 0
    ? [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
        ratio,
        value: financials.barTotal * ratio,
      }))
    : [
        { ratio: 0, value: 0 },
        { ratio: 1, value: 0 },
      ];

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', width: '100%' }}>
      {/* Header above cardview with back arrow to left of header label */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <button
            onClick={onBack}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              backgroundColor: 'white',
              border: '1px solid #e5e7eb',
              color: '#374151',
              cursor: 'pointer',
              boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
            }}
            aria-label={t.back}
          >
            <ArrowLeftIcon style={{ width: '20px', height: '20px' }} />
          </button>
          <div>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', margin: 0 }}>
              {t.taxAnalysisReport}
            </h1>
            <p style={{ color: '#6b7280', fontSize: '0.875rem', margin: '0.25rem 0 0 0' }}>
              {t.taxAnalysisReportDesc}
            </p>
          </div>
        </div>
      </div>

      {/* Period Selection Controls Bar below header label */}
      <div style={{ backgroundColor: 'white', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid #e5e7eb', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', marginBottom: '1.5rem', display: 'flex', gap: '1.25rem', flexWrap: 'wrap', alignItems: 'center' }}>
        {/* Year Dropdown */}
        <div style={{ flex: '1 1 180px' }}>
          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', marginBottom: '0.375rem' }}>
            {t.year}
          </label>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            style={{
              width: '100%',
              padding: '0.625rem 0.875rem',
              borderRadius: '0.5rem',
              border: '1px solid #d1d5db',
              backgroundColor: '#f9fafb',
              color: '#111827',
              fontSize: '0.875rem',
              fontWeight: 600,
              outline: 'none',
            }}
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        {/* Period Dropdown */}
        <div style={{ flex: '1 1 240px' }}>
          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', marginBottom: '0.375rem' }}>
            {t.period}
          </label>
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value as ReportPeriodType)}
            style={{
              width: '100%',
              padding: '0.625rem 0.875rem',
              borderRadius: '0.5rem',
              border: '1px solid #d1d5db',
              backgroundColor: '#f9fafb',
              color: '#111827',
              fontSize: '0.875rem',
              fontWeight: 600,
              outline: 'none',
            }}
          >
            <option value="annual">{t.annual}</option>
            <optgroup label={t.quartersLabel}>
              <option value="Q1">{t.quarter1}</option>
              <option value="Q2">{t.quarter2}</option>
              <option value="Q3">{t.quarter3}</option>
              <option value="Q4">{t.quarter4}</option>
            </optgroup>
            <optgroup label={t.halfYearsLabel}>
              <option value="H1">{t.halfYear1}</option>
              <option value="H2">{t.halfYear2}</option>
            </optgroup>
            <optgroup label={t.monthsLabel}>
              <option value="01">{t.monthJan}</option>
              <option value="02">{t.monthFeb}</option>
              <option value="03">{t.monthMar}</option>
              <option value="04">{t.monthApr}</option>
              <option value="05">{t.monthMay}</option>
              <option value="06">{t.monthJun}</option>
              <option value="07">{t.monthJul}</option>
              <option value="08">{t.monthAug}</option>
              <option value="09">{t.monthSep}</option>
              <option value="10">{t.monthOct}</option>
              <option value="11">{t.monthNov}</option>
              <option value="12">{t.monthDec}</option>
            </optgroup>
          </select>
        </div>
      </div>

      {/* Cardview / Window containing the Tax Analysis Report */}
      <div
        ref={printContainerRef}
        style={{
          backgroundColor: 'white',
          borderRadius: '1rem',
          border: '1px solid #e5e7eb',
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
          padding: '2rem 2.25rem',
          marginBottom: '2rem',
        }}
      >
        {/* Top line inside report: Period Income Breakdown: $ number */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: '0.5rem',
            paddingBottom: '1rem',
            borderBottom: '1px solid #e5e7eb',
            marginBottom: '1.25rem',
          }}
        >
          <h2
            style={{
              fontSize: '1.25rem',
              fontWeight: 800,
              color: '#111827',
              margin: 0,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {t.periodIncomeBreakdown}: {currencySymbol}{financials.totalIncome.toFixed(2)}
          </h2>
          <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#6b7280' }}>
            {selectedYear} · {getPeriodLabel(selectedPeriod)}
          </span>
        </div>

        {/* Legend of three small color-coded squares with text to the right of each */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1.75rem',
            flexWrap: 'wrap',
            marginBottom: '2rem',
          }}
        >
          {/* Green Net */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span
              aria-hidden="true"
              style={{
                width: '14px',
                height: '14px',
                borderRadius: '3px',
                backgroundColor: '#16a34a',
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
            <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#111827' }}>
              {t.legendNet}
            </span>
          </div>

          {/* Red Tax */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span
              aria-hidden="true"
              style={{
                width: '14px',
                height: '14px',
                borderRadius: '3px',
                backgroundColor: '#dc2626',
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
            <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#111827' }}>
              {t.legendTax}
            </span>
          </div>

          {/* Gold Exp */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span
              aria-hidden="true"
              style={{
                width: '14px',
                height: '14px',
                borderRadius: '3px',
                backgroundColor: '#eab308',
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
            <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#111827' }}>
              {t.legendExp}
            </span>
          </div>
        </div>

        {/* Ratio Bar Chart Area */}
        <div style={{ display: 'flex', alignItems: 'stretch', gap: '1rem', marginBottom: '1.5rem' }}>
          {/* Left end of bar: text Period and below that the selected (Annual, Q1, etc.) */}
          <div
            style={{
              width: '108px',
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              paddingTop: isTopCrowded ? '24px' : '12px',
              paddingBottom: '48px',
              borderRight: '1px solid #e5e7eb',
              paddingRight: '0.75rem',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6b7280', lineHeight: 1.2 }}>
              {t.period}
            </div>
            <div style={{ fontSize: '0.875rem', fontWeight: 800, color: '#111827', marginTop: '0.2rem', lineHeight: 1.25 }}>
              {getBarPeriodLabel(selectedPeriod)}
            </div>
          </div>

          {/* Right Chart Column: Top Labels -> Ratio Bar -> Bottom Tax Label -> X-Axis */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            {/* Top Labels Band: Net (above green) & Exp (above gold) */}
            <div
              style={{
                position: 'relative',
                height: isTopCrowded ? '58px' : '36px',
                width: '100%',
                marginBottom: '4px',
              }}
            >
              {/* Net Income Amount (above green segment) */}
              <div
                style={{
                  position: 'absolute',
                  bottom: isTopCrowded ? '24px' : '2px',
                  ...getPositionedStyle(financials.barTotal > 0 ? netCenterPct : 0),
                  whiteSpace: 'nowrap',
                  fontSize: '0.8125rem',
                  fontWeight: 800,
                  color: financials.netIncome >= 0 ? '#15803d' : '#dc2626',
                  fontVariantNumeric: 'tabular-nums',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: financials.barTotal > 0 && netCenterPct > 14 && netCenterPct < 86 ? 'center' : (netCenterPct >= 86 ? 'flex-end' : 'flex-start'),
                }}
              >
                <span>{formatAmountWithCode(financials.netIncome)}</span>
              </div>

              {/* Expenses Amount (above gold segment) */}
              <div
                style={{
                  position: 'absolute',
                  bottom: '2px',
                  ...getPositionedStyle(financials.barTotal > 0 ? expCenterPct : 100),
                  whiteSpace: 'nowrap',
                  fontSize: '0.8125rem',
                  fontWeight: 800,
                  color: '#a16207',
                  fontVariantNumeric: 'tabular-nums',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: financials.barTotal > 0 && expCenterPct > 14 && expCenterPct < 86 ? 'center' : (expCenterPct <= 14 && financials.barTotal > 0 ? 'flex-start' : 'flex-end'),
                }}
              >
                <span>{formatAmountWithCode(financials.expenses)}</span>
              </div>
            </div>

            {/* Stacked Horizontal Ratio Bar */}
            <div
              style={{
                width: '100%',
                height: '44px',
                borderRadius: '6px',
                overflow: 'hidden',
                display: 'flex',
                backgroundColor: '#f1f5f9',
                border: '1px solid #e2e8f0',
              }}
            >
              {financials.barTotal > 0 ? (
                <>
                  {/* Green Portion: Net Income */}
                  {financials.netPct > 0 && (
                    <div
                      title={`${t.legendNet}: ${formatAmountWithCode(financials.netIncome)} (${financials.netPct.toFixed(1)}%)`}
                      style={{
                        width: `${financials.netPct}%`,
                        minWidth: financials.netPct < 1 ? '3px' : undefined,
                        height: '100%',
                        backgroundColor: '#16a34a',
                        transition: 'width 0.25s ease',
                      }}
                    />
                  )}
                  {/* Red Portion: Taxes */}
                  {financials.taxPct > 0 && (
                    <div
                      title={`${t.legendTax}: ${formatAmountWithCode(financials.taxes)} (${financials.taxPct.toFixed(1)}%)`}
                      style={{
                        width: `${financials.taxPct}%`,
                        minWidth: financials.taxPct < 1 ? '3px' : undefined,
                        height: '100%',
                        backgroundColor: '#dc2626',
                        transition: 'width 0.25s ease',
                      }}
                    />
                  )}
                  {/* Gold Segment: Expenses */}
                  {financials.expPct > 0 && (
                    <div
                      title={`${t.legendExp}: ${formatAmountWithCode(financials.expenses)} (${financials.expPct.toFixed(1)}%)`}
                      style={{
                        width: `${financials.expPct}%`,
                        minWidth: financials.expPct < 1 ? '3px' : undefined,
                        height: '100%',
                        backgroundColor: '#eab308',
                        transition: 'width 0.25s ease',
                      }}
                    />
                  )}
                </>
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    color: '#64748b',
                  }}
                >
                  {t.noTaxDataInPeriod}
                </div>
              )}
            </div>

            {/* Bottom Label Band: Tax amount below the red segment */}
            <div
              style={{
                position: 'relative',
                height: '32px',
                width: '100%',
                marginTop: '4px',
                marginBottom: '6px',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: '2px',
                  ...getPositionedStyle(financials.barTotal > 0 ? taxCenterPct : 50),
                  whiteSpace: 'nowrap',
                  fontSize: '0.8125rem',
                  fontWeight: 800,
                  color: '#b91c1c',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {formatAmountWithCode(financials.taxes)}
              </div>
            </div>

            {/* X-Axis from 0 to bar's total amount */}
            <div style={{ width: '100%', paddingTop: '2px' }}>
              <div
                style={{
                  width: '100%',
                  height: '1.5px',
                  backgroundColor: '#334155',
                  position: 'relative',
                }}
              />
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '24px',
                }}
              >
                {axisTicks.map((tick, idx) => {
                  const pct = tick.ratio * 100;
                  const isFirst = idx === 0;
                  const isLast = idx === axisTicks.length - 1;
                  return (
                    <div
                      key={idx}
                      style={{
                        position: 'absolute',
                        left: isLast ? undefined : `${pct}%`,
                        right: isLast ? '0%' : undefined,
                        transform: isFirst || isLast ? 'none' : 'translateX(-50%)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: isFirst ? 'flex-start' : isLast ? 'flex-end' : 'center',
                      }}
                    >
                      <div style={{ width: '1.5px', height: '5px', backgroundColor: '#334155' }} />
                      <span
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#475569',
                          fontVariantNumeric: 'tabular-nums',
                          marginTop: '2px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatAxisTick(tick.value)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom line of text in the cardview: Currency Amount ($ or selected currency) */}
        <div
          style={{
            textAlign: 'center',
            paddingTop: '0.75rem',
            borderTop: '1px solid #f1f5f9',
            fontSize: '0.875rem',
            fontWeight: 700,
            color: '#374151',
          }}
        >
          {t.currencyAmountLabel} ({currencySymbol})
        </div>
      </div>

      {/* Notification Toast */}
      {exportMessage && (
        <div style={{ position: 'fixed', bottom: '100px', left: '50%', transform: 'translateX(-50%)', backgroundColor: '#1f2937', color: 'white', padding: '0.75rem 1.5rem', borderRadius: '0.5rem', boxShadow: '0 10px 15px rgba(0,0,0,0.2)', zIndex: 100, fontSize: '0.875rem', fontWeight: 600 }}>
          {exportMessage}
        </div>
      )}

      {/* Bottom Action Buttons outside the cardview */}
      <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', flexWrap: 'wrap', marginBottom: '2rem' }}>
        <button
          onClick={handleSavePdf}
          disabled={isExporting}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            backgroundColor: '#9333ea',
            color: 'white',
            padding: '0.875rem 1.5rem',
            borderRadius: '0.75rem',
            fontWeight: 700,
            fontSize: '0.9375rem',
            border: 'none',
            cursor: isExporting ? 'not-allowed' : 'pointer',
            boxShadow: '0 4px 6px rgba(147, 51, 234, 0.25)',
            transition: 'background-color 0.2s',
            opacity: isExporting ? 0.7 : 1,
          }}
          className="hover:bg-purple-700"
        >
          <PdfIcon style={{ width: '20px', height: '20px' }} />
          <span>{t.saveToPdf}</span>
        </button>

        <button
          onClick={handleSharePdf}
          disabled={isExporting}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            backgroundColor: '#059669',
            color: 'white',
            padding: '0.875rem 1.5rem',
            borderRadius: '0.75rem',
            fontWeight: 700,
            fontSize: '0.9375rem',
            border: 'none',
            cursor: isExporting ? 'not-allowed' : 'pointer',
            boxShadow: '0 4px 6px rgba(5, 150, 105, 0.25)',
            transition: 'background-color 0.2s',
            opacity: isExporting ? 0.7 : 1,
          }}
          className="hover:bg-emerald-700"
        >
          <ShareIcon style={{ width: '20px', height: '20px' }} />
          <span>{t.sharePdf}</span>
        </button>
      </div>
    </div>
  );
};

export default TaxAnalysisReport;
