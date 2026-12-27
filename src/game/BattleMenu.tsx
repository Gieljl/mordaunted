import { Modal } from "./Modal";
import { Sign } from "./Sign";
import { isStandalone } from "./device";
import { MatchView } from "./online";

/** The menu of a battle. */
export function BattleMenu({
  net,
  tutorial,
  hasOthers,
  othersWaiting,
  onDialog,
  onNews,
  onCamp,
  onClose,
}: {
  /** Online: the battle on screen. */
  net: MatchView | null;
  /** The battle on this device is that of the tutorial. */
  tutorial: boolean;
  /** Other online battles to switch to, and how many of them have something for you. */
  hasOthers: boolean;
  othersWaiting: number;
  onDialog: (dialog: "rules" | "links" | "settings" | "feedback" | "install" | "about" | "resign" | "new") => void;
  onNews: () => void;
  onCamp: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title="Menu" onClose={onClose}>
      <div className="md-menu" onClick={onClose}>
        {hasOthers && (
          <button onClick={onCamp}>
            Other battles
            {othersWaiting > 0 && <span className="md-badge" aria-label={`${othersWaiting} waiting for you`}>{othersWaiting}</span>}
          </button>
        )}
        <button onClick={() => onDialog("rules")}>Rulebook</button>
        {net && <button onClick={() => onDialog("links")}>Links for this battle</button>}
        <button onClick={() => onDialog("settings")}>Settings</button>
        <button onClick={() => onDialog("feedback")}>Send feedback</button>
        {!isStandalone() && <button onClick={() => onDialog("install")}>Add to Home Screen</button>}
        <button onClick={onNews}>What's new</button>
        <button onClick={() => onDialog("about")}>About Mordaunted</button>
        {net ? (
          net.status === "playing" && <button className="md-menu-danger" onClick={() => onDialog("resign")}>Resign</button>
        ) : (
          <button className="md-menu-danger" onClick={() => onDialog("new")}>{tutorial ? "End the tutorial battle" : "End this battle"}</button>
        )}
        <button className="md-menu-back" onClick={onCamp}><Sign of="back" /> Back to camp</button>
      </div>
    </Modal>
  );
}
