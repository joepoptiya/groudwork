import { ContactRound, MoreHorizontal, Search } from "lucide-react";
import { initials } from "../workspace/format";
import type { Contact, Entity, Item } from "../workspace/records";
import { EmptyList, PageHeading } from "../workspace/shared";

type Props = {
  filteredContacts: Contact[];
  query: string;
  setQuery: (value: string) => void;
  openModal: (entity: Entity, item?: Item) => void;
};

export default function ContactsScreen({ filteredContacts, query, setQuery, openModal }: Props) {
  return <><PageHeading kicker="YOUR NETWORK" title="Contacts" description="Keep sellers, buyers, agents, and partners close to every deal." action="Add contact" onAction={() => openModal("contacts")} /><div className="toolbar"><label className="search-box"><Search size={18} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search contacts..." aria-label="Search contacts" /></label><span className="result-count">{filteredContacts.length} contacts</span></div><div className="contact-grid">{filteredContacts.map(c => <button className="contact-card" key={c.id} onClick={() => openModal("contacts", c)}><div className="contact-card-top"><span className="contact-avatar">{initials(c.name)}</span><MoreHorizontal size={18} /></div><strong>{c.name}</strong><span className="role-chip">{c.role}</span><div className="contact-details"><span>{c.company || "Independent"}</span><span>{c.email || c.phone || "No contact details"}</span></div></button>)}</div>{!filteredContacts.length && <div className="panel"><EmptyList icon={ContactRound} title={query ? "No matching contacts" : "Your network starts here"} description="Add sellers, buyers, agents, lenders, or anyone you work with." onAdd={() => openModal("contacts")} action="Add contact" /></div>}</>;
}
