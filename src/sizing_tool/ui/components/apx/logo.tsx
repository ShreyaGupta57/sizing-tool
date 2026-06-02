import { Link } from "@tanstack/react-router";

interface LogoProps {
  to?: string;
  className?: string;
  showText?: boolean;
}

export function Logo({ to = "/", className = "", showText = true }: LogoProps) {
  const content = (
    <div className={`flex items-center gap-2 ${className}`}>
      <img
        src="/barclays-logo.png"
        alt="Barclays"
        className="h-7 w-7 object-contain"
      />
      {showText && (
        <span className="font-semibold text-lg">Barclays Sizing Tool</span>
      )}
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="hover:opacity-80 transition-opacity">
        {content}
      </Link>
    );
  }

  return content;
}

export default Logo;
