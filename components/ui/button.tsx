import * as React from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "tonal" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

type ButtonProps = React.ComponentPropsWithoutRef<"button"> & {
  variant?: Variant;
  size?: Size;
  full?: boolean;
};

const base =
  "pressable inline-flex items-center justify-center gap-1.5 rounded-md font-semibold whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed";

const sizes: Record<Size, string> = {
  sm: "tap-target min-h-8 px-3 py-1 text-caption",
  md: "min-h-10 px-4 py-1.5 text-body-s",
  lg: "min-h-12 px-5 py-2 text-body",
};

const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink hover:brightness-110",
  tonal: "bg-elevated text-text border border-line hover:border-line-2",
  ghost: "text-text-2 hover:bg-elevated hover:text-text",
  danger: "bg-danger/15 text-danger hover:bg-danger/25",
};

export function Button({ variant = "primary", size = "md", full, className, ...props }: ButtonProps) {
  return <button className={cn(base, sizes[size], variants[variant], full && "w-full", className)} {...props} />;
}

type IconButtonProps = React.ComponentPropsWithoutRef<"button"> & { label: string };

export const iconButtonClass =
  "pressable tap-target inline-flex items-center justify-center w-8 h-8 rounded-md text-text-3 hover:text-text hover:bg-elevated disabled:opacity-50";

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, className, children, ...props },
  ref,
) {
  return (
    <button ref={ref} type="button" aria-label={label} title={label} className={cn(iconButtonClass, className)} {...props}>
      {children}
    </button>
  );
});
