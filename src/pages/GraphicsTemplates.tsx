import AdminLayout from "@/components/admin/AdminLayout";
import GraphicsTemplatesTab from "@/components/brand/GraphicsTemplatesTab";

export default function GraphicsTemplates() {
  return (
    <AdminLayout title="Graphics Templates" description="Approved design files and previews for the Tech and Developer teams">
      <GraphicsTemplatesTab />
    </AdminLayout>
  );
}
