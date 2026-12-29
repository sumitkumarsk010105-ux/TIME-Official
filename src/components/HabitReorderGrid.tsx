import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Habit } from '../types';

interface DropTarget {
  index: number | null;
}

const HabitDragContext = createContext<DropTarget | null>(null);

export function useHabitDropTarget() {
  return useContext(HabitDragContext);
}

interface DragPointer {
  pointerId: number;
  pointerType: string;
  handle: SVGGElement;
  habit: Habit;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  cancelled: boolean;
}

interface HabitReorderGridProps {
  habits: Habit[];
  onReorder: (habitId: string, destinationIndex: number) => void;
  children: ReactNode;
}

export function HabitReorderGrid({ habits, onReorder, children }: HabitReorderGridProps) {
  const grid = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const pointer = useRef<DragPointer | null>(null);
  const holdTimer = useRef<number | null>(null);
  const scrollFrame = useRef(0);
  const suppressClick = useRef(false);
  const previousPositions = useRef<Map<string, DOMRect> | null>(null);
  const [draggedHabit, setDraggedHabit] = useState<Habit | null>(null);
  const [target, setTarget] = useState<DropTarget>({ index: null });

  function positionPreview(drag: DragPointer) {
    const element = preview.current;
    if (!element) return;
    const right = drag.x + 12;
    const below = drag.y + 14;
    const x = right + element.offsetWidth + 8 <= window.innerWidth ? right : drag.x - element.offsetWidth - 12;
    const y = below + element.offsetHeight + 8 <= window.innerHeight ? below : drag.y - element.offsetHeight - 14;
    element.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
  }

  function destinationAt(x: number, y: number) {
    const slot = document.elementFromPoint(x, y)?.closest<SVGElement>('[data-habit-drop-index]');
    if (!slot || !grid.current?.contains(slot) || !habits.length) return null;
    const index = Number(slot.dataset.habitDropIndex);
    return Math.min(index, habits.length - 1);
  }

  function updateTarget(drag: DragPointer) {
    const index = destinationAt(drag.x, drag.y);
    setTarget((previous) => previous.index === index ? previous : { index });
  }

  function scrollNearEdge() {
    const drag = pointer.current;
    if (!drag?.active || drag.cancelled) return;
    const edge = 60;
    if (drag.x >= 0 && drag.x <= window.innerWidth && drag.y >= 0 && drag.y <= window.innerHeight) {
      const speed = Math.max(0, drag.y - (window.innerHeight - edge)) - Math.max(0, edge - drag.y);
      if (speed) {
        const previous = window.scrollY;
        window.scrollBy({ top: speed * 0.24, behavior: 'instant' });
        if (window.scrollY !== previous) updateTarget(drag);
      }
    }
    scrollFrame.current = requestAnimationFrame(scrollNearEdge);
  }

  function clearHoldTimer() {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }

  function clearFeedback() {
    clearHoldTimer();
    cancelAnimationFrame(scrollFrame.current);
    setDraggedHabit(null);
    setTarget({ index: null });
  }

  useEffect(() => {
    function cancelDrag() {
      const drag = pointer.current;
      if (!drag || drag.cancelled) return;
      drag.cancelled = true;
      suppressClick.current = true;
      clearFeedback();
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !pointer.current) return;
      event.preventDefault();
      event.stopPropagation();
      cancelDrag();
    }

    window.addEventListener('keydown', handleEscape, true);
    window.addEventListener('blur', cancelDrag);
    return () => {
      clearHoldTimer();
      cancelAnimationFrame(scrollFrame.current);
      window.removeEventListener('keydown', handleEscape, true);
      window.removeEventListener('blur', cancelDrag);
    };
  }, []);

  useEffect(() => {
    if (!draggedHabit) return;
    document.documentElement.classList.add('habit-reorder-active');
    return () => document.documentElement.classList.remove('habit-reorder-active');
  }, [draggedHabit]);

  useLayoutEffect(() => {
    if (draggedHabit && pointer.current) positionPreview(pointer.current);
  }, [draggedHabit]);

  useLayoutEffect(() => {
    const positions = previousPositions.current;
    previousPositions.current = null;
    if (!positions || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    grid.current?.querySelectorAll<SVGGElement>('[data-habit-drag-id]').forEach((handle) => {
      const previous = positions.get(handle.dataset.habitDragId!);
      const current = handle.getBoundingClientRect();
      const matrix = handle.getScreenCTM();
      if (!previous || !matrix || !matrix.d) return;
      const dy = previous.y - current.y;
      const dx = previous.x - current.x;
      if (Math.abs(dy) < 1 && Math.abs(dx) < 1) return;
      // Animate labels within their dial. Across separate dials, fade them in at the new slot.
      const from = Math.abs(dx) < 1 && Math.abs(dy / matrix.d) <= 110
        ? { transform: `translateY(${dy / matrix.d}px)`, opacity: 0.65 }
        : { opacity: 0.45 };
      handle.animate([from, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
    });
  }, [habits]);

  function activateDrag(drag: DragPointer) {
    if (drag.active || drag.cancelled) return;
    drag.active = true;
    suppressClick.current = true;
    try {
      drag.handle.setPointerCapture(drag.pointerId);
    } catch {
      // ignore if pointer was already released
    }
    if (drag.pointerType !== 'mouse' && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(15);
      } catch {
        // ignore vibration permission errors
      }
    }
    setDraggedHabit(drag.habit);
    updateTarget(drag);
    scrollFrame.current = requestAnimationFrame(scrollNearEdge);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    suppressClick.current = false;
    const handle = (event.target as Element).closest<SVGGElement>('[data-habit-drag-id]');
    const habit = handle && habits.find(({ id }) => id === handle.dataset.habitDragId);
    if (!handle || !habit) return;

    const drag: DragPointer = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      handle,
      habit,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      active: false,
      cancelled: false,
    };
    pointer.current = drag;

    if (event.pointerType === 'mouse') {
      try {
        handle.setPointerCapture(event.pointerId);
      } catch {
        // ignore
      }
    } else {
      // Touch/pen: hold 260ms to pick up habit (preserves quick taps & normal scrolling!)
      clearHoldTimer();
      holdTimer.current = window.setTimeout(() => {
        holdTimer.current = null;
        if (pointer.current === drag && !drag.cancelled) {
          activateDrag(drag);
        }
      }, 260);
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = pointer.current;
    if (!drag || drag.pointerId !== event.pointerId || drag.cancelled) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.active) {
      const dist = Math.hypot(drag.x - drag.startX, drag.y - drag.startY);
      if (drag.pointerType === 'mouse') {
        if (dist < 5) return;
        activateDrag(drag);
      } else {
        // Moved before long-press completed -> user is scrolling, cancel hold cleanly
        if (dist >= 8) {
          clearHoldTimer();
          drag.cancelled = true;
          pointer.current = null;
        }
        return;
      }
    }
    event.preventDefault();
    updateTarget(drag);
    positionPreview(drag);
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>, drop: boolean) {
    const drag = pointer.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    clearHoldTimer();
    pointer.current = null;
    if (!drag.active && !drag.cancelled && drop) return;

    suppressClick.current = true;
    clearFeedback();
    if (!drop || drag.cancelled) return;
    const index = destinationAt(event.clientX, event.clientY);
    if (index === null || habits[index]?.id === drag.habit.id) return;

    const positions = new Map<string, DOMRect>();
    grid.current?.querySelectorAll<SVGGElement>('[data-habit-drag-id]').forEach((handle) => {
      const id = handle.dataset.habitDragId;
      if (id && !positions.has(id)) {
        positions.set(id, handle.getBoundingClientRect());
      }
    });
    previousPositions.current = positions;
    onReorder(drag.habit.id, index);
  }

  return (
    <HabitDragContext.Provider value={draggedHabit ? target : null}>
      <div
        ref={grid}
        className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2"
        onPointerDownCapture={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishDrag(event, true)}
        onPointerCancel={(event) => finishDrag(event, false)}
        onLostPointerCapture={(event) => finishDrag(event, false)}
        onClickCapture={(event) => {
          if (!suppressClick.current || event.detail === 0) return;
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {children}
      </div>
      {draggedHabit && createPortal(
        <div
          ref={preview}
          aria-hidden="true"
          data-habit-drag-preview
          className="pointer-events-none fixed left-0 top-0 z-[60] max-w-[min(14rem,calc(100vw-16px))] break-words rounded-lg border border-[var(--border-paper)] bg-paper-card px-2.5 py-1 text-xs font-semibold text-ink-primary shadow-md"
        >
          {draggedHabit.name}
        </div>,
        document.body,
      )}
    </HabitDragContext.Provider>
  );
}
