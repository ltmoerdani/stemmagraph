/**
 * MemberAuthPhoto (v398 AC3): authorized photo presentation in the sidebar.
 *
 * An img element cannot carry an Authorization header, so the photo bytes
 * are loaded via fetchMemberPhoto (Bearer) then rendered as an object URL
 * (revoked on unmount/change). A load failure (401/403/404) honestly falls back to
 * the name initials; the photo is never shown without valid authorization.
 */
import React, { useEffect, useRef, useState } from 'react';
import { getMemberPhotoApi } from '../../lib/adapters';

interface Props {
  memberId: string;
  photoUrl: string | undefined;
  name: string;
}

export const MemberAuthPhoto: React.FC<Props> = ({ memberId, photoUrl, name }) => {
  const [loaded, setLoaded] = useState<{ key: string; url: string } | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const key = `${memberId}:${photoUrl ?? ''}`;

  useEffect(() => {
    let alive = true;
    const api = getMemberPhotoApi();
    if (api === null || !photoUrl) {
      if (objectUrlRef.current !== null) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      return;
    }
    api
      .fetchMemberPhoto(memberId)
      .then((bytes) => {
        if (!alive) return;
        if (objectUrlRef.current !== null) URL.revokeObjectURL(objectUrlRef.current);
        const url = URL.createObjectURL(new Blob([bytes as BlobPart]));
        objectUrlRef.current = url;
        setLoaded({ key, url });
      })
      .catch(() => {
        if (alive) setLoaded(null);
      });
    return () => {
      alive = false;
    };
  }, [memberId, photoUrl, key]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current !== null) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  if (!photoUrl || loaded === null || loaded.key !== key) {
    return (
      <div className="w-full h-full flex items-center justify-center text-gray-400 text-4xl font-bold">
        {name.charAt(0)}
      </div>
    );
  }
  return <img src={loaded.url} alt={name} className="w-full h-full object-cover" data-testid="member-auth-photo" />;
};
