import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.ComponentPropsWithoutRef<"input">>(function Input(
  { className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        "w-full min-h-11 px-3 py-2 rounded-md bg-surface border border-line text-body-s text-text placeholder:text-text-4",
        "transition-colors focus:border-accent",
        className,
      )}
      {...props}
    />
  );
});

export function Label({ className, ...props }: React.ComponentPropsWithoutRef<"label">) {
  return <label className={cn("block mb-1.5 text-caption font-medium text-text-3", className)} {...props} />;
}
