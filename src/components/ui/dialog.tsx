"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-[99998] bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

// 창 안에 이미 [닫기]/[취소] 버튼이 있으면 우상단 X 버튼을 자동으로 숨긴다 (중복 닫기 버튼 방지 — 전역 UI 표준).
// 닫기 수단이 X뿐인 창에서는 X를 그대로 보여 준다. hideCloseButton: 항상 숨김 / showCloseButton: 항상 표시.
// 첫 화면에서 X가 잠깐 보였다 사라지는 깜빡임 방지 (브라우저에서는 layout effect)
const useIsoLayoutEffect = typeof window !== 'undefined' ? React.useLayoutEffect : React.useEffect
const OWN_CLOSE_LABELS = new Set(['닫기', '취소', 'close', 'cancel', 'đóng', 'hủy'])
function hasOwnCloseButton(root: HTMLElement): boolean {
  const buttons = root.querySelectorAll<HTMLElement>('button:not([data-dialog-x]), [role="button"]:not([data-dialog-x])')
  for (const b of Array.from(buttons)) {
    const label = (b.textContent || '').replace(/\s+/g, '').toLowerCase()
    if (OWN_CLOSE_LABELS.has(label)) return true
  }
  return false
}

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    hideCloseButton?: boolean;
    showCloseButton?: boolean;
    container?: HTMLElement | null;
  }
>(({ className, children, hideCloseButton, showCloseButton, container, ...props }, ref) => {
  // 창 본문 요소를 state로 보관: Portal 안의 본문은 DialogContent보다 늦게 붙으므로,
  // 붙는 순간 다시 그려서 아래 판단이 반드시 실행되게 한다 (ref만 쓰면 판단이 건너뛰어져 X가 남음)
  const [contentNode, setContentNode] = React.useState<HTMLDivElement | null>(null)
  const setRefs = React.useCallback((node: HTMLDivElement | null) => {
    setContentNode(node)
    if (typeof ref === 'function') ref(node)
    else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node
  }, [ref])
  // 내용 변화(탭 전환·단계 이동 등)에 따라 자체 닫기 버튼 유무를 다시 판단
  const [ownClose, setOwnClose] = React.useState(false)
  useIsoLayoutEffect(() => {
    if (hideCloseButton || showCloseButton) return
    if (!contentNode) return
    const check = () => setOwnClose(hasOwnCloseButton(contentNode))
    check()
    const mo = new MutationObserver(check)
    mo.observe(contentNode, { childList: true, subtree: true, characterData: true })
    return () => mo.disconnect()
  }, [contentNode, hideCloseButton, showCloseButton])
  const showX = showCloseButton || (!hideCloseButton && !ownClose)
  // 브라우저 전체화면(Fullscreen API) 활성화 시 모달이 전체화면 뒤로 가려지는 문제 원천 차단
  const [mountNode, setMountNode] = React.useState<HTMLElement | undefined>(() => {
    if (container) return container;
    if (typeof document !== 'undefined') {
      return (document.fullscreenElement as HTMLElement) || undefined;
    }
    return undefined;
  });

  React.useEffect(() => {
    const updateContainer = () => {
      if (container) {
        setMountNode(container);
        return;
      }
      const fsEl = typeof document !== 'undefined' ? (document.fullscreenElement as HTMLElement) : null;
      setMountNode(fsEl || undefined);
    };

    updateContainer();
    document.addEventListener('fullscreenchange', updateContainer);
    document.addEventListener('webkitfullscreenchange', updateContainer);
    return () => {
      document.removeEventListener('fullscreenchange', updateContainer);
      document.removeEventListener('webkitfullscreenchange', updateContainer);
    };
  }, [container]);

  return (
    <DialogPortal container={mountNode}>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={setRefs}
        className={cn(
          "fixed left-[50%] top-[50%] z-[99999] grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg",
          className
        )}
        {...props}
      >
        {children}
        {showX && (
          <DialogPrimitive.Close data-dialog-x="" className="absolute right-4 top-4 z-50 rounded-md p-1 opacity-70 ring-offset-background transition-all hover:opacity-100 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground cursor-pointer">
            <X className="h-4 w-4 text-slate-700" />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
})
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-1.5 text-center sm:text-left",
      className
    )}
    {...props}
  />
)
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2",
      className
    )}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-semibold leading-none tracking-tight",
      className
    )}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
