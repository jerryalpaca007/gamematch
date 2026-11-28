import AdminView from "../components/admin/AdminView";

export const metadata = {
  title: "Admin - GameMatch",
  robots: { index: false },
};

export default function AdminPage() {
  return (
    <main className="flex-1 px-3 py-6 md:px-6">
      <AdminView />
    </main>
  );
}
