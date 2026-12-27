"use client";

import { useMemo, useState } from "react";
import ContactsScreen from "@/features/contacts/contacts-screen";
import { useWorkspace } from "@/features/workspace/workspace-provider";

export default function ContactsPage() {
  const { contacts, openModal } = useWorkspace();
  const [query, setQuery] = useState("");
  const filteredContacts = useMemo(() => contacts.filter(contact =>
    `${contact.name} ${contact.role} ${contact.company || ""} ${contact.email || ""}`.toLowerCase().includes(query.toLowerCase())), [contacts, query]);

  return <ContactsScreen filteredContacts={filteredContacts} query={query} setQuery={setQuery} openModal={openModal} />;
}
