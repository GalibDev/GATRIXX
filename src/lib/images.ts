const cloud = import.meta.env.PUBLIC_CLOUDINARY_CLOUD_NAME;
export function imageUrl(name: string, width = 800): string {
  if (name.startsWith('https://res.cloudinary.com/')) {
    return name.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
  }
  return cloud
    ? `https://res.cloudinary.com/${encodeURIComponent(cloud)}/image/upload/f_auto,q_auto,c_limit,w_${width}/gatrix/${name}`
    : `/images/${name}.webp`;
}
export function imageSet(name: string): string | undefined {
  return cloud || name.startsWith('https://res.cloudinary.com/') ? [400, 800, 1280].map(w => `${imageUrl(name, w)} ${w}w`).join(', ') : undefined;
}
