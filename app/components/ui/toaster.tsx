"use client";

import { useToast } from "@/hooks/use-toast";

import { Toast, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from "@/components/ui/toast";
import { useDirection } from "@/components/ui/direction";

export function Toaster() {
  const { toasts } = useToast();
  const swipeDirection = useDirection() === "rtl" ? "left" : "right";

  return (
    <ToastProvider swipeDirection={swipeDirection}>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription>{description}</ToastDescription>}
            </div>
            {action}
            <ToastClose />
          </Toast>
        );
      })}
      <ToastViewport />
    </ToastProvider>
  );
}

/*
 * ============================================
 * TAILWIND CSS VARIABLES DOCUMENTATION
 * ============================================
 * This component is a thin wrapper that renders Toast notifications.
 * All CSS variables are inherited from the Toast component.
 * See toast.tsx for a complete list of variables used.
 */
