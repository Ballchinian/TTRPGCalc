import AttackOptionsModal from "../AttackOptionsModal";
import ManipulateCheckModal from "../ManipulateCheckModal";
import TargetVisibilityModal from "../TargetVisibilityModal";
import type { ResolveFlow } from "./useResolveFlow";

function ActionQuestion({ flow }: { flow: ResolveFlow }) {
    const { question } = flow;
    switch (question?.kind) {
        case "gate":
            return <ManipulateCheckModal checks={question.checks} onPass={flow.passGate} onFail={() => flow.failGate(question.checks)} />;
        case "visibility":
            return <TargetVisibilityModal checks={question.checks} onConfirm={flow.passVisibility} onCancel={flow.cancel} />;
        case "options":
            return <AttackOptionsModal choices={question.choices} onConfirm={flow.finish} onCancel={flow.cancel} />;
        default:
            return null;
    }
}

export default ActionQuestion;
