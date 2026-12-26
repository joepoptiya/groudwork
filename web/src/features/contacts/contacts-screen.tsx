import { useMemo } from "react";
import { ContactRound, Plus, Search } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Contact, Entity, Item } from "../workspace/records";
import { PageHeading } from "../workspace/shared";

type Props = {
  filteredContacts: Contact[];
  query: string;
  setQuery: (value: string) => void;
  openModal: (entity: Entity, item?: Item) => void;
};

export default function ContactsScreen({
  filteredContacts,
  query,
  setQuery,
  openModal,
}: Props) {
  const columns = useMemo<DataTableColumn<Contact>[]>(() => [
    {
      id: "name", header: "Name", accessorFn: c => c.name, sortFn: "text", 
      cell: ({ row: { original: c }} ) =>
        <Button variant="link" className="h-auto p-0 text-foreground" onClick={() => openModal("contacts", c)}>{c.name}</Button>,      
    },
    { id: "role", header: "Role", accessorFn: c => c.role, sortFn: "text", cell: ({ row }) => <Badge variant="secondary">{row.original.role}</Badge> },
    { id: "company", header: "Company", accessorFn: c => c.company || undefined, sortFn: "text", sortUndefined: "last", cell: ({ row }) => row.original.company || "—" },
    { id: "email", header: "Email", accessorFn: c => c.email || undefined, sortFn: "text", sortUndefined: "last", cell: ({ row }) => row.original.email || "—" },
    { id: "phone", header: "Phone", accessorFn: c => c.phone, enableSorting: false, cell: ({ row }) => row.original.phone || "—" },
  ], [openModal])

  return (
    <>
      <PageHeading
        kicker="YOUR NETWORK"
        title="Contacts"
        description="Keep sellers, buyers, agents, and partners close to every deal."
        action="Add contact"
        onAction={() => openModal("contacts")}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <InputGroup className="w-full bg-card sm:w-80">
          <InputGroupAddon><Search /></InputGroupAddon>
          <InputGroupInput 
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search contacts..."
            aria-label="Search contacts"  
          />
        </InputGroup>
        <span className="ml-auto text-sm text-muted-foreground">{filteredContacts.length} {filteredContacts.length === 1 ? "contact" : "contacts"}</span>
      </div>
      
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {filteredContacts.length
          ? <DataTable columns={columns} data={filteredContacts} getRowId={contact => contact.id} onRowClick={contact => openModal("contacts", contact)} />
          : <Empty className="min-h-72">
            <EmptyHeader>
              <EmptyMedia variant="icon"><ContactRound /></EmptyMedia>
              <EmptyTitle>{query ? "No matching contacts" : "Your network starts here"}</EmptyTitle>
              <EmptyDescription>{query ? "Try a different search" : "Add sellers, buyers, agents, lenders, or anyone you work with."}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              {query 
                ? <Button variant="outline" onClick={() => setQuery("")}>Clear search</Button>
                : <Button onClick={() => openModal("contacts")}><Plus data-icon="inline-start" /> Add contact</Button>
              }
            </EmptyContent>
          </Empty>
        }
      </div>
    </>
  );
}
