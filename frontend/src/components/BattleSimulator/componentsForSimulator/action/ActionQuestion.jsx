import AttackOptionsModal from "../AttackOptionsModal";
import ManipulateCheckModal from "../ManipulateCheckModal";
import TargetVisibilityModal from "../TargetVisibilityModal";

function ActionQuestion({ flow }) {
    const { question } = flow;
    switch (question?.kind) {
        case "gate":
            return <ManipulateCheckModal checks={question.checks} onPass={flow.passGate} onFail={flow.failGate} />;
        case "visibility":
            return <TargetVisibilityModal checks={question.checks} onConfirm={flow.passVisibility} onCancel={flow.cancel} />;
        case "options":
            return <AttackOptionsModal choices={question.choices} onConfirm={flow.finish} onCancel={flow.cancel} />;
        default:
            return null;
    }
}

export default ActionQuestion;
