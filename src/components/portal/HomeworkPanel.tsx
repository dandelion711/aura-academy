export function Panel({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div data-motion-enter className={`portal-card rounded-[26px] p-5 sm:p-6 ${className}`}>
      {children}
    </div>
  );
}
