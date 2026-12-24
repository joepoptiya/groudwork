import type { Entity, Item } from "../workspace/records";
import { PageHeading } from "../workspace/shared";
import SettingsPanel from "./settings-panel";

type Props = {
  canCreateProject: boolean;
  openModal: (entity: Entity, item?: Item) => void;
};

export default function SettingsScreen({ canCreateProject, openModal }: Props) {
  return <><PageHeading kicker="INTEGRATIONS" title="Settings" description="Connect the property data sources behind your deal research." action={canCreateProject ? "Add project" : ""} onAction={() => openModal("properties")} /><SettingsPanel /></>;
}
