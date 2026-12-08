-- Only archived, withdrawn assembly diagrams may be deleted by their admin.
-- No grants on master parts, media, suppliers or other catalogue records.
CREATE POLICY epc_delete_archived ON epc_assemblies FOR DELETE
  TO partsai_runtime
  USING (org_id=active_org() AND platform_access('admin')
    AND archived_at IS NOT NULL AND published_at IS NULL);
GRANT DELETE ON epc_assemblies TO partsai_runtime;
