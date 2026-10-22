"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Standard modal behavior: locks body scroll while open, closes when Escape is pressed,
 * and strictly traps focus inside the modal (Tab cannot escape to background content).
 *
 * REQUIRED: Attach the returned ref to the modal CONTAINER element (not the backdrop),
 * as the focus-trap queries focusable elements inside this ref.
 *
 * @example
 * const modalRef = useModalBehavior(isOpen, onClose);
 * return (
 *   <div onClick={onClose}>
 *     <div ref={modalRef} onClick={(e) => e.stopPropagation()}>...</div>
 *   </div>
 * );
 */
export function useModalBehavior<T extends HTMLElement = HTMLDivElement>(
  isOpen: boolean,
  onClose: () => void
): RefObject<T | null> {
  const modalRef = useRef<T>(null);

  useEffect(() => {
    if (!isOpen) return;
    
    // BUG FIX (Restored from A'): Always store the previous overflow value instead of 
    // blindly resetting to "auto". This prevents nested modals from unlocking the scroll 
    // of their parent modal when they close.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }

      if (event.key !== "Tab" || !modalRef.current) return;

      const focusableElements = modalRef.current.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      
      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", handleKeydown);
    return () => document.removeEventListener("keydown", handleKeydown);
  }, [isOpen, onClose]);

  return modalRef;
}