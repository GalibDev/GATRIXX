const cloud = import.meta.env.PUBLIC_CLOUDINARY_CLOUD_NAME;
export function imageUrl(name: string, width = 800): string {
  return cloud
    ? `https://res.cloudinary.com/${encodeURIComponent(cloud)}/image/upload/f_auto,q_auto,c_limit,w_${width}/gatrix/${name}`
    : `/images/${name}.webp`;
}
export function imageSet(name: string): string | undefined {
  return cloud ? [400, 800, 1280].map(w => `${imageUrl(name, w)} ${w}w`).join(', ') : undefined;
}
