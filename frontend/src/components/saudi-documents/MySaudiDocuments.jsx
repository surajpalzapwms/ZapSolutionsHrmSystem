// src/components/saudi-documents/MySaudiDocuments.jsx
// Staff self-service page: add and view your own Saudi Arabia documents.
import React from "react";
import SaudiDocumentsPanel from "./SaudiDocumentsPanel";
import { useIsSaudiCompany } from "../../utils/saudi";

const MySaudiDocuments = () => {
  const isSaudi = useIsSaudiCompany();
  return (
    <div className="p-4 lg:p-6 max-w-3xl">
      <h2 className="text-xl font-semibold text-gray-800 mb-1">My Documents</h2>
      <p className="text-sm text-gray-500 mb-4">
        Iqama, healthcare, driving license, passport and visa.
      </p>
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        {isSaudi ? (
          <SaudiDocumentsPanel mode="self" title="Saudi Arabia Documents" />
        ) : (
          <p className="text-sm text-gray-500">These documents are only used by companies in Saudi Arabia.</p>
        )}
      </div>
    </div>
  );
};

export default MySaudiDocuments;
