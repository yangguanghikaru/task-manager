// プロジェクトの追加フォーム（ProjectForm）が送る中身を作る（React に依存しない。テストする）
import type {
  ProjectCategoryValue,
  ProjectPhaseValue,
} from "@/lib/master-validation";

export type ProjectFormValues = {
  name: string;
  category: ProjectCategoryValue;
  phase: ProjectPhaseValue;
  plName: string;
};

export type ProjectPayload = {
  name: string;
  category: ProjectCategoryValue;
  phase?: ProjectPhaseValue;
  plName?: string;
};

/**
 * POST /api/projects に送る中身を作る。
 * - 業務：name・category・phase。plName は空でなければ足す
 * - 個人：name・category だけ。フェーズと PL 名は、入力が残っていても送らない（ADR-027）
 */
export function buildProjectPayload(values: ProjectFormValues): ProjectPayload {
  const { name, category, phase, plName } = values;
  if (category === "PERSONAL") {
    return { name, category };
  }
  const payload: ProjectPayload = { name, category, phase };
  if (plName !== "") {
    payload.plName = plName;
  }
  return payload;
}
