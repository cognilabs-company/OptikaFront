import { useEffect, useRef, useState } from "react";

import { useMe } from "@/api/auth";
import { errorMessage } from "@/api/errors";
import { useOpenSession, useRegisters } from "@/api/pos";
import { IconRegister } from "@/components/icons";
import { Select } from "@/components/Select";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  PageSpinner,
} from "@/components/ui";
import { useCart } from "@/features/pos/cartStore";
import { OpenSessionForm } from "@/features/pos/OpenSessionForm";
import { usePosUi } from "@/features/pos/posUi";
import { PosWorkspace } from "@/features/pos/PosWorkspace";
import { SummaryTable } from "@/features/pos/SessionView";
import { confirmAction } from "@/lib/confirm";
import { useCurrentBranch } from "@/lib/currentBranch";
import { hasPerm } from "@/lib/permissions";
import { toast } from "@/lib/toast";
import { useUi } from "@/stores/ui";

const PAGE = "flex flex-col gap-5 p-4 sm:p-6";

/** Kassa: branch → register → its open session → the sale screen. */
export function PosPage() {
  const { branch } = useCurrentBranch();
  const me = useMe().data;
  const registers = useRegisters(branch?.id);
  const [chosenId, setChosenId] = useState<string | null>(null);

  const list = registers.data ?? [];
  const register = list.find((r) => r.id === chosenId) ?? list[0]; // derived: a branch switch never keeps a stale one
  const session = useOpenSession(register?.id);
  const closed = usePosUi((s) => s.closed);
  const dismissClosed = usePosUi((s) => s.dismissClosed);
  const posMode = useUi((s) => s.posMode);

  // the shift on screen is gone and it was not closed here (that shows the Z report): tell the cashier why
  const registerId = register?.id;
  const sessionId = session.data === undefined ? undefined : (session.data?.id ?? null);
  const shown = useRef<{ registerId: string; sessionId: string | null } | null>(null);
  useEffect(() => {
    if (!registerId || sessionId === undefined) return;
    const prev = shown.current;
    shown.current = { registerId, sessionId };
    if (prev?.registerId !== registerId || !prev.sessionId || prev.sessionId === sessionId) return;
    if (usePosUi.getState().closed?.registerId === registerId) return;
    toast.warning("Smena boshqa oynada yoki qurilmada yopilgan");
  }, [registerId, sessionId]);

  const switchRegister = async (id: string) => {
    const unsaved = useCart.getState().lines.length > 0;
    if (
      unsaved &&
      !(await confirmAction({
        title: "Boshqa kassaga o'tasizmi?",
        message:
          "Savatda to'lanmagan mahsulotlar bor. Boshqa kassaga o'tsangiz, ular o'chadi.",
        confirmLabel: "O'tish",
        tone: "danger",
      }))
    )
      return;
    setChosenId(id);
  };

  if (!branch)
    return (
      <div className={PAGE}>
        <PageHeader title="Kassa" />
        <EmptyState
          icon={<IconRegister size={22} />}
          title="Filial tanlanmagan"
          hint="Yuqoridagi menyudan filialni tanlang"
        />
      </div>
    );
  if (registers.isPending)
    return (
      <div className={PAGE}>
        <PageHeader title="Kassa" subtitle={`Filial: ${branch.name}`} />
        <PageSpinner />
      </div>
    );
  if (registers.isError)
    return (
      <div className={PAGE}>
        <PageHeader title="Kassa" subtitle={`Filial: ${branch.name}`} />
        <Alert>{errorMessage(registers.error)}</Alert>
        <div>
          <Button
            variant="secondary"
            onClick={() => void registers.refetch()}
            loading={registers.isFetching}
          >
            Qayta urinish
          </Button>
        </div>
      </div>
    );
  if (!register)
    return (
      <div className={PAGE}>
        <PageHeader title="Kassa" subtitle={`Filial: ${branch.name}`} />
        <EmptyState
          icon={<IconRegister size={22} />}
          title="Bu filialda faol kassa yo'q"
          hint="Administrator kassa qo'shishi kerak"
        />
      </div>
    );

  // the POS strip shares its row with the tabs: there the shift number gives way (it is in the "Smenalar" tab)
  const inStrip = posMode && Boolean(session.data) && closed?.registerId !== register.id;
  const sessionBadge = session.data && (
    <span className={inStrip ? "hidden 2xl:inline-flex" : "inline-flex"}>
      <Badge tone="coat">{session.data.number}</Badge>
    </span>
  );
  const registerStrip =
    list.length === 1 ? (
      <div className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-2 text-sm">
        <IconRegister size={16} className="text-coat" />
        <span
          className={`font-medium text-ink ${inStrip ? "max-w-32 truncate xl:max-w-44 2xl:max-w-56" : ""}`}
          title={register.name}
        >
          {register.name}
        </span>
        {sessionBadge}
      </div>
    ) : (
      <div className="flex items-end gap-2">
        <Select
          label="Kassa"
          icon={<IconRegister size={16} />}
          value={register.id}
          onChange={(v) => void switchRegister(v)}
          options={list.map((r) => ({ value: r.id, label: r.name }))}
          className={inStrip ? "w-44 2xl:w-56" : "w-56"}
        />
        {sessionBadge && <span className="pb-2">{sessionBadge}</span>}
      </div>
    );

  const workspaceActive = Boolean(session.data) && closed?.registerId !== register.id;

  return (
    <div
      className={
        workspaceActive
          ? posMode
            ? "flex flex-col gap-2.5 p-2.5 sm:px-3.5 sm:py-2.5 md:h-[calc(100dvh-3rem)] md:overflow-hidden"
            : "flex flex-col gap-3 p-3 sm:px-5 sm:py-3 lg:h-[calc(100dvh-4rem)] lg:gap-2.5 lg:overflow-hidden"
          : PAGE
      }
    >
      {!(posMode && workspaceActive) && (
        <PageHeader
          title="Kassa"
          subtitle={`Filial: ${branch.name}`}
          actions={registerStrip}
        />
      )}
      {closed?.registerId === register.id ? (
        <Card
          className="mx-auto flex w-full max-w-md flex-col gap-4 p-4"
          aria-labelledby="z-title"
        >
          <h2 id="z-title" className="text-lg font-semibold text-ink">
            Smena yopildi: {closed.z.session.number} (Z-hisobot)
          </h2>
          <SummaryTable s={closed.z} />
          <Button onClick={dismissClosed} autoFocus>
            Tushunarli
          </Button>
        </Card>
      ) : session.isPending ? (
        <PageSpinner />
      ) : session.isLoadingError ? (
        <Alert>{errorMessage(session.error)}</Alert>
      ) : session.data ? (
        <PosWorkspace
          key={session.data.id}
          register={register}
          session={session.data}
          headerBadge={posMode ? registerStrip : undefined}
        />
      ) : hasPerm(me, "pos.session.manage") ? (
        <OpenSessionForm register={register} />
      ) : (
        <EmptyState
          icon={<IconRegister size={22} />}
          title={`${register.name}: smena ochilmagan`}
          hint="Smenani ochish huquqi bor xodim ochishi kerak"
        />
      )}
    </div>
  );
}
