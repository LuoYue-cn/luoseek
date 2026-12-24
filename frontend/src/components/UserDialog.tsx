import { useEffect, useRef, useState, type FormEvent } from "react";
import { createUser, changePassword, deleteUser } from "../lib/api";
import type { AdminUser } from "../types";

export type UserAction =
  | { kind: "create" }
  | { kind: "password" | "delete"; target: AdminUser };

export function UserDialog({
  action,
  close,
  saved,
}: {
  action: UserAction;
  close: () => void;
  saved: (created?: AdminUser) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const deleting = action.kind === "delete";
  const self = action.kind === "password" && action.target.admin;
  const label = deleting
    ? "删除用户"
    : action.kind === "create"
      ? "创建用户"
      : "修改密码";
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const password = String(data.get("password") || "");
    if (!deleting && password !== data.get("confirm"))
      return setError("两次输入的密码不一致");
    setError("");
    setBusy(true);
    try {
      if (action.kind === "create") {
        const username = String(data.get("username")).trim();
        const { id } = await createUser(username, password);
        saved({
          id,
          username,
          admin: false,
          disabled: false,
          requests: 0,
          tokens: 0,
          quota: 0,
        });
      } else {
        if (deleting) await deleteUser(action.target.id);
        else
          await changePassword(
            action.target.id,
            password,
            self ? String(data.get("current")) : undefined,
          );
        if (self) window.location.replace("/admin");
        else saved();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
      setBusy(false);
    }
  }
  const input =
    "w-full rounded-lg border border-gray-400/50 bg-transparent px-3 py-2 mt-1";
  return (
    <dialog
      ref={ref}
      aria-labelledby="user-action"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      className="m-auto w-[min(92vw,390px)] rounded-2xl p-5 backdrop:bg-black/40"
      style={{
        background: "var(--dsw-alias-bg-base)",
        color: "var(--dsw-alias-label-primary)",
      }}
    >
      <form onSubmit={submit} className="space-y-4 text-sm">
        <h2 id="user-action" className="text-lg font-semibold break-all">
          {label}
          {action.kind !== "create" && " · " + action.target.username}
        </h2>
        {action.kind === "create" && (
          <label className="block">
            用户名
            <input
              className={input}
              name="username"
              autoComplete="off"
              required
              maxLength={64}
            />
          </label>
        )}
        {deleting ? (
          <p>
            将永久删除该账号及全部聊天记录，并退出所有设备。此操作无法撤销。
          </p>
        ) : (
          <>
            {self && (
              <label className="block">
                原密码
                <input
                  className={input}
                  type="password"
                  autoComplete="current-password"
                  name="current"
                  required
                />
              </label>
            )}
            <label className="block">
              新密码
              <input
                className={input}
                type="password"
                name="password"
                placeholder="至少 8 位"
                autoComplete="new-password"
                minLength={8}
                maxLength={512}
                required
              />
            </label>
            <label className="block">
              确认新密码
              <input
                className={input}
                type="password"
                name="confirm"
                autoComplete="new-password"
                minLength={8}
                maxLength={512}
                required
              />
            </label>
            <p className="text-xs">
              {action.kind === "create"
                ? "创建普通用户，初始额度不限，可在列表中调整。"
                : self
                  ? "保存后请使用新密码重新登录。"
                  : "保存后该用户需要在所有设备上重新登录。"}
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="text-red-500">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={close}
            className="px-3 py-2"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={busy}
            className={
              "px-4 py-2 rounded-lg text-white " +
              (deleting ? "bg-red-600" : "bg-blue-600")
            }
          >
            {busy
              ? "正在处理…"
              : deleting
                ? "确认删除"
                : action.kind === "create"
                  ? "确认创建"
                  : "保存密码"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
