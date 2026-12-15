import { useId, useState } from "react";

import { useMe } from "@/api/auth";
import { errorMessage } from "@/api/errors";
import { useOpenSession, useRegisters } from "@/api/pos";
import { Alert, Button, Spinner } from "@/components/ui";
import { useCart } from "@/features/pos/cartStore";
import { OpenSessionForm } from "@/features/pos/OpenSessionForm";
import { usePosUi } from "@/features/pos/posUi";
import { PosWorkspace } from "@/features/pos/PosWorkspace";
import { SummaryTable } from "@/features/pos/SessionView";
import { useCurrentBranch } from "@/lib/currentBranch";
import { hasPerm } from "@/lib/permissions";

/** Kassa: branch → register → its open session → the sale screen. */
export function PosPage() {
  const { branch } = useCurrentBranch();
  const me = useMe().data;
  const registers = useRegisters(branch?.id);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const selectId = useId();

  const list = registers.data ?? [];
  const register = list.find((r) => r.id === chosenId) ?? list[0]; // derived: a branch switch never keeps a stale one
  const session = useOpenSession(register?.id);
  const closed = usePosUi((s) => s.closed);
  const dismissClosed = usePosUi((s) => s.dismissClosed);

  const switchRegister = (id: string) => {
    const unsaved = useCart.getState().lines.length > 0;
    if (
      unsaved &&
      !window.confirm(
        "Savatda to'lanmagan mahsulotlar bor. Boshqa kassaga o'tsangiz, ular o'chadi.",
      )
    )
      return;
    setChosenId(id);
  };

  if (!branch) return <Notice>Filial tanlanmagan</Notice>;
  if (registers.isPending) return <Loading />;
  if (registers.isError)
    return <Notice error>{errorMessage(registers.error)}</Notice>;
  if (!register)
    return (
      <Notice>
        Bu filialda faol kassa yo'q. Administrator kassa qo'shishi kerak
      </Notice>
    );

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 border-b border-line bg-surface px-4 py-2">
        {list.length === 1 ? (
          <span className="text-sm text-muted">
            Kassa:{" "}
            <strong className="font-medium text-ink">
              {register.name}
            </strong>
          </span>
        ) : (
          <>
            <label htmlFor={selectId} className="text-sm text-muted">
              Kassa
            </label>
            <select
              id={selectId}
              value={register.id}
              onChange={(e) => switchRegister(e.target.value)}
              className="rounded-md border border-field px-2 py-1 text-sm"
            >
              {list.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
      {closed?.registerId === register.id ? (
        <section
          className="mx-auto flex w-full max-w-md flex-col gap-4 p-6"
          aria-labelledby="z-title"
        >
          <h1 id="z-title" className="text-xl font-semibold text-ink">
            Smena yopildi: {closed.z.session.number} (Z-hisobot)
          </h1>
          <SummaryTable s={closed.z} />
          <Button onClick={dismissClosed} autoFocus>
            Tushunarli
          </Button>
        </section>
      ) : session.isPending ? (
        <Loading />
      ) : session.isError ? (
        <Notice error>{errorMessage(session.error)}</Notice>
      ) : session.data ? (
        <PosWorkspace
          key={session.data.id}
          register={register}
          session={session.data}
        />
      ) : hasPerm(me, "pos.session.manage") ? (
        <OpenSessionForm register={register} />
      ) : (
        <Notice>
          {register.name}: smena ochilmagan. Smenani ochish huquqi bor xodim
          ochishi kerak
        </Notice>
      )}
    </div>
  );
}

function Loading() {
  return (
    <div
      className="flex justify-center p-10 text-muted"
      role="status"
      aria-label="Yuklanmoqda"
    >
      <Spinner />
    </div>
  );
}

function Notice({
  children,
  error = false,
}: {
  children: React.ReactNode;
  error?: boolean;
}) {
  return (
    <div className="p-6">
      {error ? (
        <Alert>{children}</Alert>
      ) : (
        <p className="text-muted">{children}</p>
      )}
    </div>
  );
}
