import { Snowflake } from 'lucide-react';

export const WinterDashboardHeader = ({ title, subtitle, badge = 'Winter Season Drive', rightSlot }) => {
  return (
    <div className="winter-banner p-6 sm:p-7 mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-sky-200/30 text-xs font-semibold text-sky-100 mb-3">
          <Snowflake className="w-3.5 h-3.5" />
          <span>{badge}</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">{title}</h2>
        {subtitle && <p className="text-sky-100/90 text-sm mt-1">{subtitle}</p>}
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  );
};

export default WinterDashboardHeader;
