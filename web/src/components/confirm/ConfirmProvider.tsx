import { Button, Modal } from "@/components/ui";
import ConfirmContext, {
  type ConfirmFn,
  type ConfirmOptions,
} from "@/components/confirm/ConfirmContext";
import { type PropsWithChildren, useCallback, useMemo, useState } from "react";

interface PendingConfirm extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

const ConfirmProvider = ({ children }: PropsWithChildren) => {
  const [pending, setPending] = useState<PendingConfirm | null>(null);

  const confirm = useCallback<ConfirmFn>(
    (options) =>
      new Promise<boolean>((resolve) => {
        setPending({ ...options, resolve });
      }),
    [],
  );

  const settle = (value: boolean) => {
    pending?.resolve(value);
    setPending(null);
  };

  const contextValue = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={contextValue}>
      {children}
      <Modal
        isOpen={pending !== null}
        onClose={() => settle(false)}
        title={pending?.title ?? "Are you sure?"}
        showCloseButton={false}
        size="sm"
      >
        <p className={"text-base-content/70 text-sm"}>{pending?.message}</p>
        <div className={"modal-action"}>
          <Button
            type="button"
            color="ghost"
            className="min-h-11"
            onClick={() => settle(false)}
          >
            {pending?.cancelLabel ?? "Cancel"}
          </Button>
          <Button
            type="button"
            color="primary"
            className="min-h-11"
            onClick={() => settle(true)}
          >
            {pending?.confirmLabel ?? "Confirm"}
          </Button>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  );
};

export default ConfirmProvider;
